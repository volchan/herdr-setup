# File tree

[Français](filetree.fr.md)

The file tree shows the folder of the current terminal as an IDE-style tree: git state on every file, changed-line
counts, a branch summary, search across the whole folder, previews, a right-click menu to copy paths, create or
delete files and send them to the agent, and drag and drop. It follows the focused pane across spaces and remote
machines.

![The file tree with git colours, line counts and a one-line branch summary](images/filetree-tree.png)

## Where to find it

- The first tab of the **Files island**, at the top of the left column (see [Islands](islands.md#files-island)).
- Optional mod: if it was skipped, install it from the [Volchan's Herd window](volchan-herd.md) (**File tree**).

## Requirements

- Nothing to set up. git is used for the git colours and counts when the folder is a repository.
- herdr-core (`hc`, installed with Herdr) for creating, deleting and dropping files on this computer.
- `scp` with key-based SSH login to drop files onto a remote machine.
- Optional: Neovim, to open files in it (the mod offers to install it).
- Optional: Bun and a Claude Code hook, for the activity colours and the Recent list (see [Settings](#settings)).
- The icons come from the file-icons mod, installed with the setup.
- macOS, Linux or Windows.

## Origin and what the setup changes

The file tree comes from [github.com/cybertron288/herdr-mods](https://github.com/cybertron288/herdr-mods)
(`filetree`), itself a port of claude-code-filetree. The installer downloads it at a recorded commit and applies
the setup's changes:

- double-click or **Enter** opens the file in a [file viewer](file-viewer.md) pane next to the terminal (instead of
  the default app), with an option to open it in Neovim instead; pictures always go to the viewer;
- create files and folders, and delete them (to the Trash on this computer), from the menu or the keyboard;
- drop files from Finder or Explorer into a folder of the tree, on this computer or a remote machine; drag rows out
  to other apps;
- a compact look for the island: filter first, a one-line branch summary, icons in the menu, movable dialogs;
- remote folders work (one round trip per refresh), lighter refreshes, no work while the window is hidden;
- a Neovim keys cheat sheet, opened from the pane header of Neovim panes.

All labels, the original ones and those the setup added, are in English and French.

## Features

### Filter row and tools

- A filter field (**Filter files**) and a clear **×**. Typing searches the whole folder, including unopened folders
  (up to 200 matches, 12 levels deep, 5 in the home folder; `node_modules`, `.git` and build folders are skipped). **Enter**
  jumps to the selected match. States: **Searching…**, **No matches**.

  ![Typing in the filter shows matching files across folders](images/filetree-search.png)
- Two view chips: **Tree** and **Recent**.
- **⋯** shows a tools row:
  - in the tree: **↑** (**Up a folder**: pins the parent folder), **⌂** (**Following the focused pane** /
    **Back to the focused pane's folder**), dotfiles on or off (**Hide dotfiles (.)** / **Show dotfiles (.)**),
    **Σ** (**Show sizes** / **Show dates**), and collapse all;
  - in Recent: **Clear the list**.

A pinned folder is released when switching spaces.

### Branch summary

One line under the filter: the branch, ahead / behind counts, how many files are modified, new and deleted, and the
total of added and removed lines; or **clean**; or **not a git repository**.

### Tree

- Folders open with a click on the chevron (or with **→** / **l**). Each file has its Material icon.
- Names are coloured by git state: modified (yellow), new or untracked (green), deleted (red, struck through),
  conflict (red), renamed (blue), ignored (dim); dotfiles muted. Symlinks show "↪".
- On the right: the date (`14:32` today, `Mar 4`, `Mar 2024`) or the size (folders included, "…" while counting)
  when the panel is wide enough; `+N` / `−N` line counts on changed files; on folders, chips with the number of new
  (`?:N`), modified (`M:N`) and deleted (`D:N`) files inside; the status letter.
- Folders over 2,000 entries are cut, with a note.
- Drag a row out of the tree to drop the file in another app.
- Drag a row onto a folder of the same tree to move it there (onto a file: into that file's folder). A name already
  in that folder is left alone; a folder can't go inside itself. A notification "Moved" or "Move incomplete" says
  what happened. The folder under the drag is lit; resting on a closed folder for 1 s opens it, to go further
  down.
- Footer: the selected path, and when the Claude Code hook is on, the agent's last git action ("committed 3f9a2c1
  Add checkout validation", "pushing…", "push failed").
- Empty states: **No folder**, **Empty folder**, **Loading files…**, **Cannot open this folder**.

### Opening files

Double-click a file or press **Enter**: by default it opens in a [file viewer](file-viewer.md) pane to the right of
the focused pane (a viewer already open in that tab is replaced). Pictures always open there. Other choices are set
in [Settings](#settings): Neovim in a split, the preview inside the panel, the default app, or a custom command.

If Neovim is chosen but not installed, a dialog offers to install it in a new pane (Homebrew, apt, dnf or apk; on
Windows the official zip).

### Preview

**p** or **Space** on a file (or the preview menu item) shows it inside the panel: code highlighted, Markdown rendered.
The header has **‹** (**Back to the tree (Esc)**), the path, **↗** (**Open in default app (o)**), **⧉** (**Copy path**)
and **@** (**Send to agent**). When files are set to open in the default app or a custom command, files of remote
spaces open here instead.

### Right-click menu

![The right-click menu and the delete dialog](images/filetree-menu.png)

On a file or folder: **Formatted preview** (Markdown files, in a file viewer pane), **Edit with Neovim**, **Preview**
(in the panel), **Open with the default app**, **Show in Finder** (**Show in folder** elsewhere), **Copy relative
path**, **Copy absolute path**, **Send to the agent**; then **New file…**, **New folder…**; then **Delete…** (red).
A file of a remote space opens with this computer's default app: it is copied first into
`~/.cache/herdr-filetree/<machine>/` (on macOS it is marked as downloaded, so Gatekeeper checks it before anything
runs it). A web page (`.html`) opens in this computer's browser instead, through an SSH tunnel to a small web server
on the machine (Python 3.7 or later), so the styles, scripts and pictures beside it load too. The server serves only
the page's own folder and what is under it (a link like `../style.css` does not load), at an address that holds a
random 128-bit token (other users of the machine and web pages can't guess it); it listens only on the machine's
`127.0.0.1` and stops after 4 hours, on every system. Showing in Finder is only offered on this computer.

**Edit with Neovim** is offered on every file but pictures, on this computer or a remote machine, whatever the
`open` setting: it opens the file in Neovim, in a new pane to the right of the focused one. Neovim is found on
Windows too (on the `PATH`, or where the install dialog put it); when it is missing, the same install dialog shows.

### Create, delete, drop

These open as small movable windows over the dimmed app (**Esc** or a click outside closes them).

- **New file** / **New folder** (menu, or **n** / **N**): asks for a name and creates it in the selected folder. Errors:
  "A name can't be empty or contain /", "{name} already exists".
- **Delete** (menu, or **Delete** / **Backspace**): asks first. On this computer the file goes to the Trash (Recycle
  Bin on Windows); a folder goes with everything inside. On a remote machine there is no Trash: the dialog warns in
  red that it is permanent. A notification then says "Moved to the Trash" or "Deleted".
- **Drop files** from Finder or Explorer onto the tree: a window lists the dropped files and shows a folder tree to
  choose where they go (the folder under the pointer is suggested, else the selected one). Existing files are never overwritten. A notification "Dropped" or
  "Drop incomplete" says what was copied, what was already there and what failed. On a remote machine the files are
  copied over `scp` in SFTP mode, so a name with spaces or shell characters arrives as it is (an `scp` too old for
  SFTP mode is replaced by `tar` over `ssh`).

### Send to agent

**a** (or the menu item, or **@** in the preview) types `@path` into the agent of the shown tab, as a mention, and
restores the clipboard. With no agent in the tab: "No agent in this tab", "Start one, then send the path again".

### Recent and Claude activity

With the Claude Code hook installed (see [Settings](#settings)), the tree shows what Claude Code does in the folder:
files it reads flash purple, files it writes orange and commits green, fading over 45 seconds; folders open by
themselves to show the activity; a file mentioned with `@` in the prompt is selected. The Recent view lists those files, newest
first, with an R / W / C pill, the folder, "read", "wrote" or "committed" and the age; **→** or **l** shows the file in
the tree. Without the hook, Recent stays empty: "Files Claude reads and writes here show up in this list".

![The tree showing Claude's reads and commits, and the Recent view](images/filetree-activity.png)

### Neovim keys

The **nvim keys** chip in the header of a Neovim pane opens a cheat sheet: **Neovim keys**, "In normal mode. Press Esc
first if a key types text.", then modes, saving and quitting, moving, editing, searching, windows and tabs, help.

### Keyboard

With the panel focused:

| Key | Action |
|-----|--------|
| **j** / **k**, **↑** / **↓**, **PgUp** / **PgDn**, **Home** / **End** | Move |
| **l** / **→**, **h** / **←** | Open / close a folder |
| **Enter** | Open the file |
| **Space** | Open or close a folder, preview a file |
| **p** | Preview |
| **y** / **Y** | Copy the relative / absolute path |
| **a** | Send `@path` to the tab's agent |
| **.** | Show or hide dotfiles |
| **/** | Filter |
| **Esc** | Clear the filter or the selection; in a preview, back to the tree |
| **1** / **2** | Tree / Recent |
| **n** / **N** | New file / new folder |
| **Delete** / **Backspace** | Delete |
| **o** | In a preview, open with the default app |

## Settings

Optional file `~/.config/herdr-app/mods/filetree/config.json` (kept across updates). Without it, the defaults apply:

```json
{ "open": "pane", "column": "date", "activity": "reads and writes", "follow": true }
```

| Key | Values | Default |
|-----|--------|---------|
| `open` | `"pane"`: file viewer next to the terminal; `"nvim"`: Neovim in a split; `"preview"`: inside the panel; `""`: the default app; any other text: a command, with `{path}` and `{dir}` replaced | `"pane"` |
| `column` | `"date"` or `"size"`: the column shown first | `"date"` |
| `activity` | `"reads and writes"`, `"reads"`, `"writes"`: which Claude Code activity is shown; anything else turns it off | `"reads and writes"` |
| `follow` | `true`: folders open by themselves to show Claude's activity | `true` |

An invalid file shows a notification "filetree: config.json is invalid" and the defaults apply.

**Claude Code activity hook** (optional, not installed by the setup): the activity colours and the Recent list need a
Claude Code hook that runs `bun "$HOME/.config/herdr-app/mods/filetree/bridge.ts"` (Bun required) on prompt
submission and on file and Bash tool use. See the original project's README for the exact hook settings.

## Troubleshooting

- **"No folder"**: no terminal is focused and the space has no folder. Click into a terminal.
- **"Cannot open this folder"**: the folder no longer exists or cannot be read.
- **No git colours**: the folder is not inside a git repository.
- **Files open in the default app instead of a pane** (or the other way round): check `open` in `config.json`.
- **Recent stays empty**: the Claude Code hook is not installed (see [Settings](#settings)).
- **A remote drop fails**: `scp` needs a key-based SSH login to that machine.
- **A remote web page does not open**: the machine needs `python3` (3.7 or later), and this computer `curl` or
  `wget`.

<!-- IMAGES:
filetree-tree.png: the Files island on the tree of a demo repo on branch feat/auth-refactor: branch summary line, folders with ?:/M:/D: chips, a deleted file struck through, date column, footer with the selected path.
filetree-search.png: the filter field with "cart" typed and two results, one selected.
filetree-menu.png: the right-click menu open on a Markdown file (all items, delete in red), and next to it the delete dialog for a file on this computer ("goes to the Trash" text, Cancel and red Delete).
filetree-activity.png: two states: the tree with files coloured for read, written and committed, footer showing a "committed 3f9a2c1" chip; and the Recent view with 4 rows (R, W, C pills, ages).
-->
