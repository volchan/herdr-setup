# Revive

[Français](revive.fr.md)

Revive remembers which coding-agent session runs in which Herdr terminal (Claude Code, Codex, Pi, oh-my-pi, Droid,
Cursor) and brings it back after a reboot or a restart of herdr-core: the terminal's new shell resumes the same
session by itself. Its window lists the sessions that need attention, resumes lost ones, and forks a running session
into a new pane or tab.

![The Revive window](images/revive-window.png)

## Where to find it

- **Cmd+Shift+R** on macOS, **Ctrl+Shift+R** on Windows and Linux: opens the Revive window.
- Optional mod: install it from the [Volchan's Herd window](volchan-herd.md) (**Revive**).

The resume itself works in the background, even when the window is closed. **Esc** closes the window.

## Requirements

- Node.js on the `PATH` (Revive's engine is a Node script).
- herdr-core (`hc`), installed with Herdr.
- zsh or bash: Revive adds a short block to the shell's startup file so a new shell can resume its session.
- One of the supported agents: Claude Code, Codex, Pi, oh-my-pi, Droid or Cursor. Gemini, Copilot and OpenCode are not
  supported (the [Volchan's Herd window](volchan-herd.md) says so next to them).
- This computer only: sessions in remote spaces are not handled yet.
- macOS and Linux. On Windows the automatic resume is not covered: Revive only writes zsh and bash startup files.

## Origin and what the setup changes

Revive comes from [github.com/dmazlum/herdr-revive](https://github.com/dmazlum/herdr-revive). The setup ships a copy of
version 0.8.0 with one change, its texts in English and French (they follow the setup's language), offers it as an
optional mod, and binds **Cmd+Shift+R** to open it (**Ctrl+Shift+R** on Windows and Linux). Messages written by Revive's
engine (errors, why a session can't be remembered) stay in English.

New Revive releases show in the **Updates** window like the other external mods ([mod-updates](mod-updates.md)),
which merges them with the setup's changes. Copying Revive's own update prompt to an agent instead would replace the
whole folder and lose the translations.

## Features

### First use: Install

The window's footer says whether Revive is set up:

- **Ready: Claude Code, Codex, zsh** (green) with the key hints "↵ resume · F fork · R refresh";
- **Setup isn't complete** (amber) with what is missing, for example "Claude Code hooks missing · shell block missing",
  and an **Install** button (**Installing…**). It adds Revive's hooks to the agents' settings (Claude Code, Codex,
  Droid, Cursor), the extensions for Pi and oh-my-pi, and the block in the zsh and bash startup files. A notification
  confirms: "Installed. New agent sessions are remembered from now on."

From then on, a session is remembered at its first message.

![Setup isn't complete](images/revive-setup.png)

### Header and strips

- **Revive**, the version, "Agent sessions, remembered on their terminals", and **Esc**.
- **Came back** (green): "2 sessions came back", how long ago, and where ("Claude Code in billing-api · webhook
  retries, Claude Code in infra · autoscaling review"), with **Dismiss**. Shown for sessions resumed in the last 15 minutes.
- **New release** (accent): "Revive v{new} is out", the installed version, a prompt to give to an agent with **Copy**,
  **What changed**, **Later** and **Stop checking**. Checked at most once a day.

### Focused terminal

A card for the terminal that was focused when the window opened: the agent's icon and name, the short session ID, the
folder, carried options as small chips (for example `--model opus`), and a state:

| State | Meaning | Buttons |
|-------|---------|---------|
| **Running** (green) | The session runs here | **Fork right** (**F**), **Below** (**D**), **New tab** (**T**): a new terminal starts a fork of this session, in the same folder |
| **Lost to a restart** (amber) | The terminal came back without its session | **Resume** (**Enter**) |
| **Interrupted** (amber) | The session stopped without ending | **Resume** |
| **Resume failed** (red) | The automatic resume did not work | **Resume**, **Copy command** |

![A session lost to a restart](images/revive-lost.png)

- A Claude Code session started before Revive was installed shows **Remember** (**Remembering…**).
- Forking is disabled when the session has no message yet ("Send it one first"), and for Cursor ("can't fork a session").
- A session started with `CLAUDE_CONFIG_DIR` shows the command to run by hand in a shell, with **Copy command**.
- A session whose folder is missing, owned by another user, or writable by others is not resumed (the card says why).
- Other cards: **No agent in this terminal** ("Start one here and Revive remembers it from its first message."),
  **The focused terminal is on another machine** ("Revive works on this computer for now."), **Looking…**.

### Needs you, Other sessions

- **NEEDS YOU** (with a count): sessions lost, interrupted or failed. Each row has the agent, the short ID, where it
  ran ("billing-api · 1", or "infra · autoscaling review · resumed 12m ago" for a resumed one), its state, an
  **Auto** switch and a **Resume** button.
- **OTHER SESSIONS**: the rest, with their **Auto** switch.
- **Auto** turns the automatic resume on or off for that terminal.
- Claude Code sessions Revive does not know yet show "not remembered" and **Remember**.
- Click a row to close the window and go to that terminal.

### Empty state

**No sessions remembered yet**: "Start an agent in a Herdr terminal. Revive remembers its session at the first
message and brings it back after a reboot or a core restart.", with the agents installed here.

### Keyboard

**Esc** close · **R** refresh · **F** / **D** / **T** fork right, below or in a new tab · **Enter** resume. The window
refreshes every 4 seconds while open.

## Settings

- **Auto** per terminal, in the window.
- `REVIVE_AUTO=0` in the environment turns the automatic resume off everywhere.

## Troubleshooting

- **"Setup isn't complete"**: click **Install**. Run it again after installing a new agent.
- **"Couldn't run node"** (red note): Node.js is not installed or not on the `PATH` Herdr sees. Install Node.js and
  restart the terminal.
- **A session does not come back after a reboot**: it must have been remembered first (it needs one message), the shell
  block must be installed (footer **Ready**), and **Auto** must be on for that terminal. Use **Resume** in the window.
- **"Resume failed"**: open the window and try **Resume**, or use **Copy command** and run it in the terminal.
- **Nothing for a remote space**: Revive works on this computer only for now.

<!-- IMAGES:
revive-window.png: the window with the green "2 sessions came back" strip,  a focused Claude Code session Running (chips --model opus, buttons Fork right / Below / New tab), NEEDS YOU with 2 lost sessions (Claude Code and Codex, Resume buttons), OTHER SESSIONS with 2 rows and Auto switches, footer "Ready: Claude Code, Codex, zsh". Neutral folder and space names.
revive-setup.png: footer "Setup isn't complete" with "Claude Code hooks missing · shell block missing" and the Install button, and the green "2 sessions came back" strip under the header.
revive-lost.png: the focused terminal card "Lost to a restart" with the Resume button.
-->
