# Revive

[Français](revive.fr.md)

Revive remembers which coding-agent session runs in which Herdr terminal and brings it back after a reboot or a
restart of herdr-core: the terminal's new shell resumes the same session by itself. Its window lists the sessions that
need attention, resumes lost ones, forks a session into a new pane, tab or Git worktree, and saves groups of sessions
to reopen later.

![The Revive window](images/revive-window.png)

## Where to find it

- **Cmd+Shift+R** on macOS, **Ctrl+Shift+R** on Windows and Linux: opens the Revive window.
- Optional mod: install it from the [Volchan's Herd window](volchan-herd.md) (**Revive**).

The resume itself works in the background, even when the window is closed. **Esc** closes the window.

## Requirements

- Node.js 22 or later on the `PATH` (Revive's engine is a Node script).
- herdr-core (`hc`), installed with Herdr.
- zsh or bash on macOS and Linux, PowerShell on Windows: Revive adds a short block to the shell's startup file so a new
  shell can resume its session.
- One of the supported agents: Claude Code, Codex, Grok, Droid, Pi, oh-my-pi, Antigravity, Copilot, Cursor, Muse or
  OpenCode. All but Claude Code are experimental. Gemini is not supported.
- This computer only: sessions in remote spaces are not handled yet.

## Origin and what the setup changes

Revive comes from [github.com/dmazlum/herdr-revive](https://github.com/dmazlum/herdr-revive). The setup ships a copy of
version 0.20.0 with one change, its texts in English and French (they follow the setup's language), offers it as an
optional mod, and binds **Cmd+Shift+R** to open it (**Ctrl+Shift+R** on Windows and Linux). Messages written by Revive's
engine (errors, why a session can't be remembered) are translated too; a raw error from Git or the system, or a message
added by a newer Revive, shows as it is.

New Revive releases show in the **Updates** window like the other external mods ([mod-updates](mod-updates.md)),
which merges them with the setup's changes. Copying Revive's own update prompt to an agent instead would replace the
whole folder and lose the translations.

## Features

### First use: Install

The window's footer says whether Revive is set up:

- **Ready** (green) with the number of agents and the shells, for example "3 agents · zsh";
- **Setup isn't complete** (amber) with what is missing, for example "Claude Code hooks missing · shell block missing",
  and an **Install** button (**Installing…**). It adds Revive's hooks, extensions or plugins to the agents found here,
  and the block in the shell's startup file. A notification confirms: "Installed. New agent sessions are remembered
  from now on."

From then on, a session is remembered at its first message.

![Setup isn't complete](images/revive-setup.png)

### Header and strips

- **Revive**, the version, how many sessions are running and need attention, **Recovery**, **Snapshots** and a close button.
- **Came back** (green): "2 sessions came back", how long ago, and where ("Claude Code in billing-api · webhook
  retries, Claude Code in infra · autoscaling review"), with **Dismiss**. Shown for sessions resumed in the last 15 minutes.
- **New release** (accent): "Revive v{new} is out", the installed version, a prompt to give to an agent with **Copy**,
  **What changed**, **Later** and **Stop checking**. Checked at most once a day.

### Focused terminal

A card for the terminal that was focused when the window opened: the agent's icon and name, the short session ID, the
folder, carried options as small chips (for example `--model opus`), and a state:

| State | Meaning | Buttons |
|-------|---------|---------|
| **Running** (green) | The session runs here | **Fork right** (**F**), **Below** (**D**), **New tab** (**T**): a new terminal starts a fork of this session, in the same folder. **Fork into Worktree** (**W**) when available |
| **Lost to a restart** (amber) | The terminal came back without its session | **Resume** (**Enter**), and the fork buttons when Revive can verify the conversation |
| **Interrupted** (amber) | The session stopped without ending | Same as above |
| **Resume failed** (red) | The automatic resume did not work | Same as above |

![A session lost to a restart](images/revive-lost.png)

- A Claude Code, Codex or Grok session started before Revive was installed shows **Remember** (**Remembering…**).
- Forking is disabled when the session has no message yet ("Send it one first"), and for agents that
  can't fork a session (Antigravity, Copilot, Cursor, Muse, OpenCode).
- A session started with `CLAUDE_CONFIG_DIR` shows the command to run by hand in a shell, with **Copy command**.
- A session whose folder is missing, owned by another user, or writable by others is not resumed (the card says why).
- Other cards: **No agent in this terminal** ("Start one here and Revive remembers it from its first message."),
  **The focused terminal is on another machine** ("Revive works on this computer for now."), **Looking…**.

### Fork into a worktree

**Fork into Worktree** (**W**) continues a running Codex conversation in a separate Git checkout, on a new branch. It
shows the source branch and commit, the local changes (they stay in the source folder), the branch name to edit and the
destination; **Create and fork** confirms. **Review worktree fork** shows the result again later. Only the Codex version
Revive has verified (0.177.3) allows it.

### Needs attention, Other sessions

- **NEEDS ATTENTION** (with a count): sessions lost, interrupted or failed. Each row has the agent, the short ID, where
  it ran ("billing-api · 1", or "infra · autoscaling review · resumed 12m ago" for a resumed one), its state, an
  **Auto** switch and a **Resume** button.
- **OTHER SESSIONS**: the rest, with their **Auto** switch.
- **Auto** turns the automatic resume on or off for that terminal.
- **Continue** (oh-my-pi only) also restarts an unfinished turn when the session comes back; it may run its tools again.
- Sessions Revive does not know yet show "not remembered" and **Remember**.
- Click a row to close the window and go to that terminal.

### Recovery

**Recovery** groups the remembered sessions of this computer: **Recoverable**, **Failed**, **Missing**, **Running** and
**Saved**. **Resume**, **Retry** and **Forget** act on one session or a whole group; a group and **Forget** ask for
confirmation. **Forget** only removes Revive's record: terminals, conversations and snapshots stay intact.

### Snapshots

**Snapshots** saves the current sessions under a name (**New snapshot**, **Save snapshot**) and reopens them later in new
tabs (**View**, **Restore snapshot**), skipping those already running. Snapshots stay on this computer and hold no
conversation text.

### Reboot messages

**Reboot messages** (**M**, in the footer) holds two texts to edit:

- **BEFORE A REBOOT**: **Send to all agents** (**S**, twice) types it into every agent running on this computer, except
  those waiting on a question.
- **AFTER A REBOOT**: off by default. Claude Code, Codex, Cursor and Antigravity receive it as first prompt when Revive
  resumes them by itself after a machine reboot. Not sent on Windows (PowerShell).

### Empty state

**No sessions yet**: "Start an agent in a local terminal and send a message. Your sessions will appear here for
recovery, snapshots and forks.", with the agents installed here.

### Keyboard

**Esc** back or close · **R** refresh · **F** / **D** / **T** fork right, below or in a new tab · **W** fork into a
worktree · **M** reboot messages · **Enter** resume. The window
refreshes every 4 seconds while open.

## Settings

- **Auto** per terminal, in the window.
- `REVIVE_AUTO=0` in the environment turns the automatic resume off everywhere.

## Troubleshooting

- **"Setup isn't complete"**: click **Install**. Run it again after installing a new agent.
- **"Couldn't run Revive"** (red note): Node.js is not installed or not on the `PATH` Herdr sees. Install Node.js and
  restart the terminal.
- **A session does not come back after a reboot**: it must have been remembered first (it needs one message), the shell
  block must be installed (footer **Ready**), and **Auto** must be on for that terminal. Options that lift approvals or
  the sandbox are left out of an automatic resume. Use **Resume** in the window.
- **"Resume failed"**: open the window and try **Resume**, or **Copy command** when it is shown, and run it in a
  shell that has what the card asks for.
- **Nothing for a remote space**: Revive works on this computer only for now.

<!-- IMAGES:
revive-window.png: the window with the green "2 sessions came back" strip,  a focused Claude Code session Running (chips --model opus, buttons Fork right / Below / New tab), NEEDS ATTENTION with 2 lost sessions (Claude Code and Codex, Resume buttons), OTHER SESSIONS with 2 rows and Auto switches, footer "Ready 2 agents · zsh". Neutral folder and space names.
revive-setup.png: footer "Setup isn't complete" with "Claude Code hooks missing · shell block missing" and the Install button, and the green "2 sessions came back" strip under the header.
revive-lost.png: the focused terminal card "Lost to a restart" with the Resume button.
-->
