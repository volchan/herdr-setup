# Islands

[Français](islands.fr.md)

Islands is the look of the whole setup: every part of the Herdr window is a rounded card (an "island") floating over
the wallpaper, with a narrow rail of spaces on the left, a top bar with the tabs, framed terminal panes in the
centre, and side columns of panels. This page describes the layout and the parts that belong to it: the rail, the
top bar, the pane headers, the Files / Changes / Git island, right-click menus, notifications, and moving side
blocks around. The panels that fill the side columns have their own pages.

![The islands layout](images/islands-overview.png)

## Where to find it

The installer switches Herdr to the islands layout. It is always on; there is nothing to open. To return to it after
trying another layout, use Herdr's layout switch (**Cmd+Shift+L** in the setup's keys).

## Requirements

- Herdr with the setup installed. macOS, Linux or Windows.
- git, for the Changes tab, the worktree and Clean up branches… items of the space menu and the git line of the spaces
  list.
- The JetBrainsMono Nerd Font, installed by the installer, for code, paths and counters.

## Layout map

![The whole setup, every block labelled](images/setup.png)

Shortcuts on this page are the macOS ones. Windows and Linux get Herdr's own default shortcuts (**Ctrl+Shift+…** and
**Alt+…**, e.g. **Ctrl+Shift+T** for a new tab), plus **Ctrl+Shift+R** for Revive and **Ctrl+Shift+A** for automatic
titles. Herdr's help (**Ctrl+?**) lists them all.

- **Rail** (left edge): window buttons, the spaces, and the rail foot buttons.
- **Left side column**: [Machine stats](stats-panel.md) on top, the **Files island** ([File tree](filetree.md),
  [Changes](#changes-tab), [Git graph](git-graph.md)), then [DevPod controls](devpod-controls.md) and
  [Forwarded ports](port-forward.md).
- **Centre**: the top bar (tabs and **Commands**) and the terminal panes.
- **Right info column**: [Today's calendar](calendar-day.md) on top, then [Timesheet](timesheet.md),
  [Pull requests](pull-requests.md) and [GitHub project](gh-project.md) (hidden when the repository has no project).
- **Bottom**: the [Claude Code session bar](session-bar.md).

Optional mods that are not installed leave no gap: their blocks are taken out of the layout. The two side columns can
be resized by dragging their edge (from 240 to 600 pixels). Herdr remembers sizes, hidden blocks and the open tab
of the Files island.

## Rail

### Window buttons

On macOS the system's traffic lights sit at the top of the rail. On Windows and Linux the setup draws three round
buttons in the same place: close, minimise and maximise (the symbols show when the pointer is over them; maximise
becomes restore when the window is maximised). Dragging the top of the rail, the tab strip or the area around
**Commands** moves the window; a double-click maximises it.

### Spaces

![The rail folded and the drawer open](images/islands-rail-drawer.png)

Folded (the default), the rail shows one tile per space:

- the first letter of the space's name; the shown space is tinted with the accent colour and outlined;
- a small mark at the top right when an agent in the space is working, waiting for input, or done; a violet clipboard
  when a [Plannotator review](reviews.md) waits there (a blocked agent's red mark stays first);
- no tooltip: resting on a tile unfolds the drawer. When the rail stays folded (for example with the pointer at the
  very edge of the window), a card beside the tile shows the space's name, its branch or folder, and its agent's
  state;
- click to show the space, right-click for the [space menu](#right-click-menus);
- a dashed **+** tile at the end (tooltip **New space**) creates a space in the home folder;
- with remote machines, tiles are grouped by machine under a small label ("mac", "pc" or "local" for this
  computer, the machine name otherwise); click the label to collapse or expand that machine's tiles.

**Drawer**: rest the pointer on the rail (a space tile or a foot button) for a moment and it slides open to show the
full list; a quick pass toward the window edge doesn't open it. It folds back when the pointer leaves. The drawer
shows:

- **Spaces** and a **+** button;
- with remote machines, one group per machine: **This machine** or the machine name, its state when it is not
  connected (for example "asleep", "unreachable"), a **+** to create a space there, a connected / offline mark, and a
  chevron to collapse the group. An empty connected machine offers **New space there**; a machine still loading shows
  **Loading…**;
- a machine that was rebuilt or replaced shows "rebuilt ·" and **Connect** (tooltip **This machine was rebuilt or
  replaced. Click to connect to the new one.**), then **Connecting…**; an error shows in red;
- one row per space: the letter tile with its agent mark, the name, and a second line. The second line is a yellow
  pill with the branch and ahead / behind counts (for example "feat/wishlist ↑2 ↓1") when the branch is unusual
  (not main or master, not the space's own name) or not in sync; otherwise a short agent state (**agent working**,
  **agent blocked**, **agent done**, **review waiting**), the branch, or the folder;
- worktree spaces are listed right under the space of their main checkout, indented, with a branch icon;
- drag a row onto another row of the same machine to reorder spaces (an accent line shows where it lands).

Keyboard (setup's keys, macOS): **Cmd+N** new space, **Ctrl+1…9** show space N, **Cmd+Alt+]** / **Cmd+Alt+[** next /
previous space, **Shift+F2** rename the space, **Cmd+B** hide or show the rail.

### Rail foot

Icon buttons at the bottom of the rail, in three groups split by a thin line: Reviews; Containers and Revive; then
Volchan's Herd, Add a machine and Herdr's settings. When the rail is folded, each has a tooltip with its name; in the open
drawer, the name appears next to the icon. Resting on them unfolds the drawer, the same way as on the spaces.

| Button | Opens | Marks |
|--------|-------|-------|
| **Reviews** (clipboard with a check; labelled "3 reviews waiting", or with a single review its title, space and age) | The [reviews list](reviews.md). Only shown while a Plannotator review waits. | Violet, with a count; amber when the only reviews left belong to machines that stopped answering |
| **Containers** (orbit icon for OrbStack, Docker mark otherwise; labelled with the runtime and its version, e.g. "OrbStack 2.2.5") | The [Containers window](containers.md) for the shown space's machine. Only shown when that machine has Docker. | Accent dot and "{runtime} {version} available" when an OrbStack, Docker Desktop or Docker Engine update is out |
| **Revive** | The [Revive window](revive.md). Only shown when Revive is installed. | |
| **Volchan's Herd** | The [Volchan's Herd window](volchan-herd.md); its Appearance section holds the [wallpaper](wallpaper.md) settings. With a new setup version, it opens on [Updates](volchan-herd.md#updates) | A number pill when a new setup version is out; otherwise an accent icon and a small mark while something is left: settings to do, optional mods a new version added and not shown yet, the setup folder gone, even if the window was never opened. It opens by itself once, on its welcome, at the first launch after a first install |
| **Mod updates** | The [Mod updates window](mod-updates.md). Only on the computer that publishes the setup. | Accent icon and a number badge when external mods have updates |
| **Add a machine** | Herdr's dialog to add a remote machine over SSH | |
| **Herdr settings** | Herdr's settings (also **Cmd+,**) | Accent dot when a Herdr update is ready |

![The rail foot in the open drawer, with its marks](images/islands-rail-foot.png)

Containers, Volchan's Herd and Mod updates open as dialogs over the dimmed app; opening one closes the
others.

## Top bar

### Tabs

![The top bar](images/islands-topbar.png)

- The shown space's name, then one pill per tab, then **+**.
- The active tab is tinted with the accent colour and has a small **x** to close it.
- A mark before the name when the tab's agent is working, waiting for input, or done.
- Tab names: the name given to the tab, else the program's name (or "Terminal"); a zoomed tab ends with " Z".
- **Click** to show a tab, **double-click** to rename it, **drag** a tab onto another to reorder, **right-click** for
  the [tab menu](#right-click-menus).
- **Scroll** or swipe on the strip to go to the previous or next tab (one tab per swipe).
- **Drop files** from Finder or Explorer on the strip: up to 4 files open in [file viewer](file-viewer.md) panes
  next to the focused pane (viewers already open in that tab are replaced).
- When tabs do not fit, inactive tabs shrink to their program icon (the name in a tooltip); with even more, the
  tabs around the active one are shown and the ones at the edges fade.
- **+** (tooltip **New tab**) opens Herdr's new menu: a terminal, an agent, a new space, a new or
  existing worktree.

Keyboard (macOS): **Cmd+T** new tab, **Cmd+W** close tab, **Ctrl+Tab** / **Ctrl+Shift+Tab** or **Cmd+Shift+]** /
**Cmd+Shift+[** next / previous tab, **Cmd+1…9** tab N, **F2** rename the tab.

### Commands

At the right end of the top bar, a **Commands** box shows the shortcut (**⇧⌘P** on macOS, **Ctrl ⇧ P** elsewhere).
Click it to open Herdr's command palette.

## Pane headers

Every terminal pane has a 30-pixel header, even when it is alone in its tab.

![Two panes with their headers, one hovered](images/islands-pane-headers.png)

- The program's icon (agents in the accent colour) and the pane's name (the name given to it, else the program's
  name, for example "Claude Code" or "zsh").
- For agents, the agent's current title after a dot, for example "Claude Code · Refactor auth middleware".
- The current folder, with the home folder shown as `~`.
- The agent's state: a mark and a short word when it is working (**working**), waiting for input (**asking**, red) or
  done (**done**).
- **nvim keys** on panes running Neovim (tooltip **Neovim keys cheat sheet**): opens a cheat sheet of Neovim keys.
- On hover, four buttons on the right: split right, split down, zoom / unzoom, close.
- Click the header to focus that pane. The focused pane has a light outline.

Keyboard (macOS): **Cmd+D** split right, **Cmd+Shift+D** split down, **Cmd+Shift+Enter** zoom, **Cmd+Shift+W** close
the pane, **Cmd+Alt+arrows** move the focus, **Cmd+Alt+Shift+arrows** swap panes.

## Files island

The island at the top of the left column holds three tabs, switched by a segmented control on top:

- **Files**, the file tree ([File tree](filetree.md));
- **Changes** (this label is not translated yet), with a grey chip giving the number of changed files (hidden at 0);
- **Git** ([Git graph](git-graph.md)).

The island always stays open; clicking a segment only switches the view. The segmented control is also the
island's handle to [move it](#moving-side-blocks). While another tab is shown, Git does no work and Changes only
counts the changed files for its chip.

### Changes tab

![The Changes tab with a diff](images/islands-changes.png)

The uncommitted changes of the current repository, with a diff and a one-step commit. It follows the
focused terminal: its folder (or the space's folder) and its machine, so it also works in remote spaces.

- Header: **Changes**, "N files", and the total of added (green) and removed (red) lines.
- File list (up to 1,000 files, with "Showing the first 1,000 changed files" past that): a coloured letter
  (**A** added or new, **M** modified, **D** deleted, **U** conflict), the folder dimmed and the file name, and the
  "+n" / "−n" line counts. Click a file to see its diff; click again to deselect it. The first file's diff opens
  automatically.
- Diff: line numbers, hunk headers, added lines in green and removed lines in red, horizontal scroll for long lines.
  New files are shown whole as added lines. Limits: 1,500 lines per diff, long lines cut with
  "… (line truncated)".
- Messages: **Select a file to view its changes**, "Binary file · no text diff", "Binary file changed",
  "No text diff available", "Cannot preview this file (binary, too large, or unreadable)".
- **Commit bar**: a **Commit message** field and a **Commit** button (enabled once a message is typed). **Enter** or
  the button commits **every change, new files included** (there is no per-file staging). **Committing…** while it
  runs; the field empties and the list refreshes when it is done.
  - If new files would be added (or more than 1,000 files), the first press asks for confirmation:
    "N untracked files will be added to the commit. Press Enter again to confirm." Press **Enter** again (or click
    again) within 8 seconds.
  - On failure: **Commit failed:** and git's message.
  - **Esc** leaves the field.
- Empty states: **Loading changes…**, **No uncommitted changes**, **No folder**, **Not a git repository**.
- Refresh: local repositories update live as files change; remote ones every 10 seconds while the tab is shown.

## Right-click menus

![The space menu on a git repository](images/islands-menu-space.png)

A small menu opens at the pointer. Each item shows its keyboard shortcut when it has one. Use the mouse, or
**↑** / **↓** to move, **Enter** to run and **Esc** to close.

- **Tab menu** (right-click a tab): **Rename**, **New tab**, **Close tab** (red).
- **Terminal menu** (right-click a terminal; Shift+right-click when its program takes the mouse): **Copy** (the
  selection; in programs that take the mouse, like Claude Code, select with Shift+drag), **Paste**, **Select all**, then **Rename**, **Split right**, **Split down**, **Zoom**, where
  right-clicks go, **Close pane** (red).
- **Space menu** (right-click a space tile or row): **Rename**; when the space's folder is in a git repository, **New
  worktree** and **Open a worktree**; when it is a linked worktree, **Remove the worktree**; in a git repository,
  **Clean up branches…** (opens the [branch clean-up](branch-cleanup.md) dialog); then **Browser…** (opens
  [Volchan's Herd › Rules by folder](volchan-herd.md#rules-by-folder) on this machine's tab, where links open, with the
  space's folder and machine filled in); **Claude account…**
  when the space's machine has Claude Code (or Claude account rules by folder), with the account new agents there get
  on the right once its rules are read (amber "{account}, not signed in" when it has no login; opens
  [Volchan's Herd › Rules by folder](volchan-herd.md#rules-by-folder) on the space's machine tab and folder); then **Close space**
  (red, Herdr asks for confirmation). The worktree items open Herdr's worktree dialog. They and Clean up branches…
  appear a moment after the menu opens, once git has answered.

## Notifications

![Notifications](images/islands-toast.png)

Every notification, from Herdr or any mod, shows as a card at the bottom right:

- a coloured tile: blue for information, green for success, amber for a warning, red for an error; a title ending
  in "…" (for example "Pushing…") shows the "in progress" mark;
- the title and one line of text; multi-line output shows its last 4 lines in monospace;
- **Open** when the notification has an action (for example the setup update notification opens Volchan's Herd › Updates);
- a thin bar along the bottom edge that shrinks as time runs out (errors have none and stay until closed);
- **x** to close it without running its action. Clicking the card runs the action and closes it.

When a remote machine needs a login, the card reads "{machine} needs a login", shows the command
`hc machine login <machine>` and a **Copy** button (which turns into **Copied**).

## Moving side blocks

![Dragging the Pull requests block: dashed outline and the copy of the block](images/islands-drag.png)

The blocks of the two side columns can be rearranged by dragging their header: the Files island (by its segmented
control), DevPod, Forwarded ports, Timesheet, Pull requests and GitHub project.

- Press the header and move a few pixels: the block hides, a dashed outline of the same size shows where it will
  land, and a small copy of the block follows the pointer.
- Move over another block: the outline goes above it (upper half) or below it (lower half), in either side column.
- Release: the block takes the outline's place. The new order is saved in the layout and survives updates.

The machine stats and today's calendar bars at the top of the columns stay where they are.

## Settings

- **Islands opacity**: the setup's default in `~/.config/herdr-app/mods/islands-workspace-chrome/settings.json`, the
  value set in Herdr (kept by setup updates, one value for the whole app, remote machines included) in `~/.config/herdr-app/data/islands-workspace-chrome/opacity.json` (same keys, it wins):

  ```json
  { "opacity": 0.95, "main_opacity": 0.95 }
  ```

  `opacity` is the fill of the islands and side panels, `main_opacity` the background of the terminal panes and
  their headers, from 0 (fully transparent) to 1 (solid). The default in the setup is 0.95: the wallpaper shows
  through slightly. Changes apply as soon as the file is saved. `opacity` and `main_opacity` share one slider on the
  [Appearance section](wallpaper.md) of Volchan's Herd, which sets both to the same value in `opacity.json`.
- **Wallpaper**: see [Wallpaper](wallpaper.md).
- **Theme**: the layout follows the theme chosen in Herdr's settings.
- **Language**: the setup's labels follow the switch in the [Volchan's Herd window](volchan-herd.md).
- **Keyboard shortcuts**: `~/.config/herdr-app/keys.json`.

## Where the parts come from

The layout and four of its mods come from the islands project of
[github.com/CodeyPacker/herdr-mods](https://github.com/CodeyPacker/herdr-mods) (the layout, the rail and top bar
chrome, the spaces list, the tab strip, the pane header). The installer downloads them at a recorded commit and
applies the setup's changes. What the setup visibly changes:

- a rail of letter tiles instead of a wide sidebar, opening as a drawer on hover, with the rail foot buttons
  (Containers, Revive, Volchan's Herd are new) and their badges;
- three columns instead of one work area: the Files island always open (with Changes and Git), side panels, and
  the session bar at the bottom;
- the **Commands** box in the top bar, and window buttons drawn on Windows and Linux;
- worktree actions and shortcut hints in the right-click menus, tab drop to open files, one tab per swipe;
- calm state marks instead of spinners, the focused pane outlined, the theme no longer forced;
- the wallpaper, notifications, the Changes tab and block dragging, which are the setup's own mods;
- English and French labels; lighter git checks and polling.

The Changes tab, the menus, the notifications and the drag outline are setup mods. The external parts are updated
with the setup itself (Volchan's Herd › [Updates](volchan-herd.md#updates)).

## Troubleshooting

- **The window does not look like the pictures**: another layout is active. Switch back to **islands** with Herdr's
  layout switch.
- **The rail does not open on hover**: move the pointer onto it and rest a moment; a fast sweep to the screen edge
  does not open it. **Cmd+B** hides the whole rail; press it again to bring it back.
- **The Containers button is missing**: the shown space's machine has no `docker` command. See [Containers](containers.md).
- **Changes says "Not a git repository"**: the focused terminal is not inside a git repository. Focus a terminal
  in one.
- **Commit failed**: read git's message under the field. Common causes: no git identity (`git config user.name`
  and `user.email`), or a pre-commit hook that refused the commit.
- **A block is missing from a side column**: GitHub project hides itself when the repository has no project;
  optional mods that are not installed have no block. Install them from the [Volchan's Herd window](volchan-herd.md).

<!-- IMAGES:
islands-overview.png: the whole Herdr window on macOS, dark theme, with the wallpaper, English. Rail folded with 7 space tiles, left column (Machine stats bar, Files island on the tree of a demo repo "acme-shop", DevPod and Forwarded ports cards), centre with the top bar (space "acme-shop", tabs "auth refactor" active, "server") and two panes side by side (Claude Code and zsh) with their headers, right column (calendar bar, Timesheet, Pull requests with 2 PRs, GitHub project), session bar at the bottom. Neutral demo names only.
islands-rail-drawer.png: two shots side by side: the rail folded (tiles with state marks, dashed +) and the drawer open: rows "acme-shop" (shown), a worktree row "feat-billing" nested under it, "acme-web" with a yellow pill "feat/wishlist ↑2 ↓1", "billing-api", "infra", "docs-site", a home space "~"; no remote machine group; the rail foot labels at the bottom.
islands-rail-foot.png: the drawer open on the rail foot of an installed copy, labels visible in three groups (Docker Desktop 4.37.1 available, Revive | Volchan's Herd with its number pill, Add a machine, Herdr settings), with the Containers dot.
islands-topbar.png: the top bar alone: space name "acme-shop", tabs "auth refactor" (active, with x), "release notes" (waiting mark), "flaky tests" (done mark), "server", then +, and on the right the Commands box with ⇧⌘P.
islands-pane-headers.png: a tab split in two: left Claude Code pane header "Claude Code · Refactor auth middleware", ~/code/acme-shop, working mark; right zsh pane in ~/code/acme-shop/packages/server, hovered so the four buttons show; the left pane focused with its outline.
islands-changes.png: the Files island on the Changes tab for a demo repo: 5 files (one A new, three M, one D), +/- counts, the first file's diff shown, commit message typed in the field, Commit enabled. The segment shows "Changes 5".
islands-menu-space.png: the space menu opened on a space in a git repository: Rename (Shift F2 chip), New worktree, Open a worktree, Clean up branches…, Browser…, Claude account… (Claude Code on that machine), Close space in red; keyboard highlight on New worktree.
islands-toast.png: two notifications stacked: the info "Volchan's Herd update" with Open and its time bar, and a red error notification without bar.
islands-drag.png: mid-drag of the Pull requests block: the dashed outline in the left column under the Files island, a ghost card of the block (no pointer shown).
-->
