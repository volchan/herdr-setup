# Claude Code session bar

[Français](session-bar.fr.md)

The session bar is the thin bar at the bottom of the window. On the left it shows the focused terminal's folder, its
git branch and counts, and the agents that need attention. On the right, when the focused terminal runs Claude Code, it
shows the model, the effort, and how much of the context window and of the 5-hour and 7-day quotas are used.

![The session bar on a Claude Code pane: folder, branch, git counts, agent chips, model and meters](images/session-bar-wide.png)

## Where to find it

- At the bottom of the window, under the panes and side columns (see [Islands](islands.md#layout-map)).
- Optional mod, offered when Claude Code is installed: if it was skipped, install it from the
  [Volchan's Herd window](volchan-herd.md) (**Claude Code session bar**).

## Requirements

- git, for the branch and counts.
- Claude Code, for the right side, with the bar's Claude Code plugin. The setup installs its own copy of the plugin,
  `session-bar@herdr-setup`, along with the mod (it replaces the original `session-bar@herdr-mods`, which writes
  to a wrong folder on Windows).
- Remote spaces work too (`sh` on the remote machine).
- macOS, Linux or Windows (Git for Windows' `sh`).

## Origin and what the setup changes

The bar comes from [github.com/cybertron288/herdr-mods](https://github.com/cybertron288/herdr-mods)
(`session-bar`). The installer downloads it at a recorded commit and applies the setup's changes:

- **agent chips**: the agents that are working, waiting for input or done, with a hover card listing them all;
- **remote machines**: the git state and Claude Code info of terminals on other machines are shown (previously,
  nothing was);
- lighter polling, and none while the window is hidden;
- the setup's look: monospace text, pill counters, the full `~/…` folder, model and effort in one chip;
- an account chip (see below).

All the bar's labels (tooltips, git menu, notifications, router chip, Claude Code card) are in English and French.

## Features

### Left side

- **Folder**: the focused pane's folder, with the home folder shown as `~` (full path in the tooltip).
- **Branch** (accent): click to copy it ("Copied"). Tooltip "Tracks origin/main · click to copy". Shows "detached" on a
  detached HEAD.
- **↑ N** (tooltip "N to push") and **↓ N** ("N to pull"): click either to open the git menu.
- **Changed** count (pencil, tooltip "N uncommitted (M untracked) · open Changed") and **conflicts** (red warning,
  "N with conflicts · open Changed"): click to bring the file tree of the Files island to the front.
- **Staged** count and **stash** count, when the bar is wide enough.
- **Agent chips**: up to 3 agents that are not idle (fewer on a narrow bar), the most urgent first (waiting for
  input, then done, then working), each tinted with its state colour and named after its space; extra agents fold into
  "+n". Click a chip to focus that agent's pane. Hovering over the chips shows a card listing every agent with its
  space, machine, pane or tab, and state.

![The agents hover card, listing each agent with its state](images/session-bar-agents.png)

### Git menu

![The git menu opened from the push and pull counts](images/session-bar-git.png)

From **↑** or **↓**: **Push N commits** (to the upstream), **Pull N commits** (fast-forward only), **Fetch** ("update ↑ ↓
from the remote"). A notification follows: "Pushing…", then "Pushed" with git's last line, or "Pushing failed" with
its error (same for pull and fetch).

### Right side (Claude Code)

Shown only when the focused pane runs Claude Code.

- **Model chip** (accent): for example "Opus 5.5 · high" (the effort when the bar is wide enough); the tooltip gives
  the full model ID and the context window size.
- **Meters**: **ctx** (context window), **5h** and **7d** (the 7-day quota), each with a small bar and a percentage.
  A meter turns amber at 80% and red at 95%. On a narrow bar only ctx is shown.
- **Router chip**: only when the third-party Claude Code plugin cc-model-router is installed: "Router on", "off" or
  "disabled", with a tooltip explaining the state.
- **Account chip**: with several Claude Code accounts on this computer (see
  [Several Claude Code accounts](../README.md#several-claude-code-accounts)), the account the session runs under, named
  after its organisation, with the tooltip "Claude account: {name} ({folder})". The plugin writes the session's
  config folder; the chip stays hidden with a single account. With
  [rules by folder](../README.md#account-by-folder), a session that runs on another account than the one its folder
  now gives (it started before the rule) shows the chip in amber, even with a single account, with the tooltip
  "Started on {account} before the rule. New agents in this folder start on {rule}". A file
  `~/.local/state/herdr-session-bar/<terminal id>.account` that holds a name (written by a custom Claude Code status
  line, for example) wins over the organisation, and is the only source for a terminal on a remote machine.
- Clicking the model, a meter or the router chip opens a card: **CLAUDE CODE**, the model, effort and context size, one row
  per meter, and "updated N min ago".

![The Claude Code card: model, effort, context size and the meters](images/session-bar-claude.png)

The values come from the Claude Code plugin, which writes them at the start of a session and after each turn. The
setup installs the plugin in every Claude Code account; the effort it falls back on is the one in that account's
`settings.json`.

### Sizes

- 900 pixels and wider: every meter, 3 agent chips.
- 620 to 900: effort, staged and stash counts, 2 agent chips.
- Narrower: the ctx meter only, 1 agent chip.

## Settings

None in the bar. The Claude Code plugin has one option: a line under the Claude Code prompt with the same
information, for use outside Herdr. It is off by default.

## Troubleshooting

- **The right side stays empty** with Claude Code focused: the plugin is missing or has not written anything yet. Check that
  `session-bar@herdr-setup` is installed and enabled in Claude Code (`/plugin`), then send a message in Claude Code.
  Running the installer again installs the plugin again. If the original plugin
  was installed by hand, run `claude plugin uninstall session-bar@herdr-mods`.
- **Windows, the bar stays empty**: the original plugin writes to the wrong folder; the setup's copy fixes it. See
  the [README](../README.md#troubleshooting).
- **Only the folder is shown**: the folder is not a git repository.
- **"Pushing failed"**: read git's message in the notification (no upstream, rejected push, no access).

<!-- IMAGES:
session-bar-wide.png: the full-width bar on a focused Claude Code pane in a demo repo: folder, branch, ↑ ↓ counts, changed, staged, stash, three agent chips plus "+1", "Pro", "Opus 5.5 · high", ctx, 5h and 7d meters.
session-bar-agents.png: the agents hover card open with 4 agents (asking, done, working, working), none idle.
session-bar-git.png: the git menu open from ↑ (push, pull, fetch); may be re-shot.
session-bar-claude.png: the Claude Code card: model line with effort and context size, three meters with bars, "updated 0 min ago".
-->
