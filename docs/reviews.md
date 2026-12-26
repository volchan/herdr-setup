# Reviews

[Français](reviews.fr.md)

Plannotator is a review tool for coding agents: an agent sends it a plan, a diff or a document, and waits in its
terminal until a person approves, denies or comments in the browser. With several agents and several machines, these
reviews are easy to miss. The setup lists every review that waits, on this computer and on every remote machine Herdr
is connected to, and marks the space it belongs to.

It is part of the base: nothing to install besides [Plannotator](https://github.com/backnotprop/plannotator) itself.

![The Reviews button with its count, and a space tile with the violet review mark](images/reviews-rail.png)

## Where to find it

- **Rail button**: a clipboard with a check (labelled "3 reviews waiting"), the first button of the rail's foot. It is only there while at
  least one review waits. It is violet, with a count; with a single review, its tooltip names it ("Plan: Add CSV
  export, boutique, 4 min"). It turns amber when the only reviews left belong to machines that stopped answering.
- **Space tiles**: a violet clipboard mark on the tile, in the drawer row and on the space's card, in place of the
  agent's working mark, while a review waits in that space; the row reads **review waiting**. An agent that is
  blocked (red mark) stays first.

A click on the button opens the list in a dialog over the window. Nothing shows when no review waits.

## The list

![The reviews list: a plan to approve, a code review waiting for feedback, and a review on a machine that stopped answering](images/reviews-popup.png)

One row per review, the one waiting longest first (rows of machines that stopped answering at the end):

- an icon for its kind: a page for a plan, two branches for a code review, a speech bubble for an annotation, a target
  for a goal setup;
- its title: "Plan: <the plan's first heading>", "Code review: <repository or pull request>", "Annotate <file>";
  hovering over it shows the full title and when it started;
- the space it belongs to, the machine (**This machine** or the machine's name) and the agent (for example
  "Claude Code", with "plan v2" when the plan was revised);
- how long it has been waiting (refreshed every 30 seconds);
- **Approve or deny** (violet) when the agent waits for a decision (plans, goal setups, and reviews started with
  `--gate`), **Feedback** otherwise;
- a terminal button that shows the agent's terminal.

Click a row (or select it with the arrow keys and press **Enter**) to open the review in the browser chosen for its
folder in [Volchan's Herd › Rules by folder](volchan-herd.md#rules-by-folder), under the **Plannotator** kind. A review on a remote
machine opens through the port the [Forwarded ports](port-forward.md) block forwards here; until that port is
forwarded the row is greyed, with "Port 52114 of nas not forwarded here yet: see Ports". **Esc** or the close
button (top right) closes it.

### Machines that stop answering

The rows of a machine that stops answering stay, greyed, with "unreachable, 3 min ago" in amber: the list keeps the last
answer and asks again every 10 seconds. They can't be opened until the machine answers.

## How it works

- A review that waits is a file in `~/.plannotator/sessions` (one per Plannotator process still running). The
  setup reads that folder on this computer as soon as it changes, and on each connected remote machine every
  10 seconds through Herdr's own connection (every 60 seconds while the window is hidden).
- A session file whose process has ended, or whose process number now belongs to another program (numbers come back
  after a reboot), is left out.
- Each new review is read once more: its command line (`--gate`), the terminal it was started from, its folder, and
  the plan's first heading (from Plannotator's own page). Archive browsing (`plannotator archive`) is not a review and
  is left out.
- Each review takes a free port: the setup sets `PLANNOTATOR_PORT=0` in every Claude Code account and adds a line to
  the account's `CLAUDE.md` so agents read a review's address in its session file instead of assuming a port (see
  [Several Claude Code accounts](../README.md#several-claude-code-accounts)).

## Requirements

- [Plannotator](https://github.com/backnotprop/plannotator) on the machines where agents run.
- On remote machines: `sh`, `ps` and `curl` (Linux and macOS), or PowerShell (Windows).

## Settings

None.

## Troubleshooting

- **The terminal button is greyed** ("Agent's terminal not found"): the agent's terminal is closed, or the review runs
  on Windows, where a program's environment can't be read: Windows reviews are matched to a space by folder only.
- **A row has no space**: no space is open on its folder on that machine, and its terminal isn't one Herdr shows.
- **A remote review stays greyed**: its port isn't forwarded yet. The Forwarded ports block needs `ssh` to that
  machine; when the same port is already used or reserved here, the review opens on another free one.
- **A review is missing**: its Plannotator process ended (the session file goes with it), or the machine is not
  connected in Herdr.
