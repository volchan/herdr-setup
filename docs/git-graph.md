# Git graph

[Français](git-graph.fr.md)

Git graph shows the history of the current repository as a graph: coloured lanes, branches, tags and
remotes, commit details with their diffs, and right-click menus for everyday git actions (checkout, branch, merge,
rebase, push, tag…), each with a confirmation. When the folder is not a repository but contains several, it lists
them all (Manygit) with their state.

![The Git tab on a repository, with branches, tags, remotes and uncommitted changes](images/git-graph-graph.png)

## Where to find it

- The **Git** tab of the **Files island**, at the top of the left column (see [Islands](islands.md#files-island)).
- Optional mod: if it was skipped, install it from the [Volchan's Herd window](volchan-herd.md) (**Git graph**).

It follows the focused terminal: its folder and its machine (remote spaces included).

## Requirements

- git on the space's machine.
- Manygit uses `sh` and `find` (on Windows, those of Git for Windows).
- macOS, Linux or Windows.

## Origin and what the setup changes

Git graph comes from [github.com/rabeeh-ta/herdr-git-graph](https://github.com/rabeeh-ta/herdr-git-graph). The
installer downloads it at a recorded commit and applies the setup's changes:

- it does no work while its tab is hidden (Files or Changes shown) or while the Herdr window is hidden, and catches
  up as soon as it is shown again: fewer git processes in the background;
- Manygit works on Windows;
- it takes the islands look (bold title, no frame of its own inside the island);
- its texts follow the setup's language (English or French).

The labels below are the English ones.

## Features

### Header and toolbar

- **Git**, and the current branch in an accent chip (or "detached at 1a2b3c4d").
- **Fetch** (when the repository has remotes, tooltip **Fetch from remote**, **Fetching…** while it runs) and
  **Refresh** (**Refresh repository data**).
- **Update Graph** with an accent dot when a newer release of the mod is out (see [Update window](#update-window)).
- **All branches** / **Current**: shows every branch, or only the history of the current one.
- **Remotes**: shows remote branches.

### The graph

- Columns **Graph**, **Description** and **Date**, plus **Author** and **Commit** when the panel is wide enough. Drag a
  column edge to resize it; double-click it to reset.
- Coloured lanes, one dot per commit (the current commit is a ring). Labels on commits: branches (the checked-out one
  filled, with a check), a branch and its remote together (`main | origin`), remote branches alone (cloud icon), tags
  (amber), HEAD when detached. Merge commits are dimmed.
- When there are uncommitted changes, a first row **Uncommitted changes (N)** linked to HEAD by a dashed line.
- 300 commits at a time; **Load 300 more commits** at the bottom (also triggered by scrolling to the end).
- Dates are relative ("5m", "3h", "2d", "Mar 4", "Mar 2024").

### Details and diffs

![Commit details and a diff](images/git-graph-details.png)

Click a commit to open a details strip under the graph (drag its top edge to resize it; double-click to reset).

- **Commit 1a2b3c4d** (or **Uncommitted changes**, with **Open Changes**, which switches to the
  [Changes tab](islands.md#changes-tab)), and **×** to close.
- Subject, commit, parents, author, date, committer and the full message.
- "N files +add −del" and one row per file with its status letter and line counts.
- Click a file for its diff (**‹ Files** to go back): line numbers, added and removed lines in colour.

### Right-click menus

![A branch label menu, and the Create branch dialog opened from a commit](images/git-graph-menu.png)

Menus open at the pointer; use the mouse, or **↑** / **↓**, **Enter** and **Esc**.

- **On a commit**: **Add tag…**, **Create branch…**, **Checkout…**, **Cherry pick…**, **Revert…**,
  **Merge into {current}…**, **Rebase {current} on this commit…**, **Reset {current} to this commit…**,
  **Copy commit hash**, **Copy commit subject**, **Copy full commit message**.
- **On a branch label**: **Checkout branch**, **Rename branch…**, **Delete branch…**, **Merge into {current}…**,
  **Rebase {current} on this branch…**, **Push branch…**, **Copy branch name**.
- **On a remote branch**: checkout (a local branch that tracks it), **Merge into {current}…**,
  **Delete remote branch…**, **Copy branch name**.
- **On a tag**: **Delete tag…**, **Push tag…**, **Copy tag name**.
- **On the uncommitted row**: **Commit…**, **Stash uncommitted changes…**, **Reset uncommitted changes…**,
  **Show in Changes panel**.

**Double-click** a branch label to check it out.

### Confirmation dialogs

Every action that changes the repository opens a small dialog first, with what will happen, its options, **Cancel** and
the action button (**Enter** confirms, **Esc** cancels). Options include checking out the new branch, an annotated tag
message, force delete, creating a merge commit even when a fast-forward is possible, **Soft** / **Mixed** / **Hard** reset
(Hard in red), the remote to push to and **Set as upstream**, staging every change before committing, and including untracked
files in a stash. Branch names are checked ("Branch name is empty.").

If the branch or HEAD changed while the dialog was open, the action stops: "The repository's branch or HEAD changed.
Close this action, refresh the graph, and review it again."

### Notifications

Success: "Checked out feature/x", "Created branch x", "Tagged 1a2b3c4d as v1.2.0", "Merged branch x",
"Pushed x to origin", "Committed", "Pulled origin/main", "Stashed uncommitted changes", "Fetched", "Copied".
Failure: **Couldn't do that** with the last lines of git's message, or "Git didn't run".

### Manygit

![Manygit: the list of repositories, and its settings popup](images/git-graph-manygit.png)

When the focused folder is not a repository but has repositories inside (up to 3 levels deep by default), the tab
becomes **Manygit**:

- "N repos" and **Fetch all** (**Fetch all repositories**, "Fetching 3/8…"); at the end "Fetched 8 repositories" or
  "Fetched 6 of 8 repositories" (the failed ones show git's error on their row).
- Repositories grouped by subfolder. Each row shows the name, a dot and count of uncommitted files, ↑ to push, ↓ to pull, a
  state ("no remote", "not pushed", "upstream gone", "fetch failed"), the newest tag (optional) and the branch. Rows
  update live.
- Click a row to open its graph; **‹ Manygit** (**Back to repositories**) goes back; the repository chip
  (**Switch repository**) opens a list to jump to another one.
- Right-click a row: start an agent or a terminal in a new tab there, **Pull…** / **Push…** / **Push and set
  upstream…** / **Fetch**, **Commit…** / **Stash…** / **Reset…** when it has changes, **Open on github.com**,
  **Copy path**, **Copy branch name**.
- The gear (**Graph settings**): **Scan depth** (1 to 5, default 3) and **Show tags**.

The home folder and the system root are not scanned (too big).

### Update window

When a newer release of the mod is out (checked at most once a day on GitHub), **Update Graph** opens a window:
"Git Graph v{new} is out", the installed version, a prompt to give to an agent, **What changed**, and **Stop checking**,
**Later**, **Release page**, **Copy prompt**. In the setup, updates of this mod come with the setup's own
[updates](volchan-herd.md#updates); the publishing computer merges each new version with the setup's changes in
[Mod updates](mod-updates.md).

### Empty states

- **No folder**: "Focus a terminal to see the history of the repository it's in."
- **Not a git repository**: the folder is not a repository and holds none within the scan depth.
- **No commits yet**: "Make the first commit and it shows up here."
- **Can't read the history** with git's error; **Loading history…**.

**Esc** steps back: closes the repository list, then the diff, then the details, then goes back to Manygit.

## Settings

- **Scan depth** and **Show tags**: the gear in Manygit.
- Column widths and the details height are remembered.

## Troubleshooting

- **"Not a git repository"**: focus a terminal inside a repository, or raise **Scan depth** in Manygit's settings.
- **The graph looks out of date**: it refreshes when the repository changes and when the tab is shown. Use
  **Refresh** to force it and **Fetch** to get remote changes.
- **"Couldn't do that"**: read git's message in the notification (unresolved merge conflicts, a dirty tree, a refused
  push).
- **Update Graph says a new version is out**: wait for the setup's next [update](volchan-herd.md#updates), which
  brings it with the setup's changes kept (on the publishing computer: review it in [Mod updates](mod-updates.md)).

<!-- IMAGES:
git-graph-graph.png: the Git tab, wide, on a demo repo: branches with a merge, a tag, main | origin label, the uncommitted row on top, Author and Commit columns visible, fictive authors.
git-graph-details.png: a commit selected with the details strip, then a file's diff in the strip.
git-graph-menu.png: two crops side by side: the right-click menu on a branch label, and the Create branch dialog (opened from a commit's action) with "Check out the new branch" checked.
git-graph-manygit.png: two crops side by side: Manygit with a few repositories in groups (some with changes, ahead, behind, "no remote", "upstream gone", tags shown), and the settings popup with Scan depth and Show tags.
-->
