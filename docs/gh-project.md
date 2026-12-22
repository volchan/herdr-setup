# GitHub project

[Français](gh-project.fr.md)

The GitHub project panel shows the GitHub Project (the boards of GitHub Projects) linked to the current repository:
the current sprint or phase, overall progress by status, and the items that are blocked, in progress or
ready, with a hover card per item. It appears only for repositories that have an open project, and folds away
otherwise.

![The GitHub project panel](images/gh-project-panel.png)

## Where to find it

- **The Project panel**: in the right column of the islands layout, under Pull requests. It can be dragged by its
  header to the other side column.
- It follows the current terminal: the folder of the focused pane of the active tab (or the space's folder), on
  the space's machine.
- It shows itself when the repository is on GitHub and has at least one open project, or when GitHub access needs
  fixing (so it can say so). Otherwise it slides away. For a repository seen before, it shows or hides immediately.
- **The item card**: hover over an item. The card opens beside the panel.

## Requirements

- **git** on the space's machine, and **Python 3** on this computer (`python3`; `python` on Windows).
- The repository's `origin` remote on github.com.
- The GitHub CLI signed in **with the `read:project` scope**:

  ```sh
  gh auth login -h github.com -s read:project      # first sign-in
  gh auth refresh -h github.com -s read:project    # already signed in: add the scope
  ```

  **Connect GitHub** in the Volchan's Herd window runs the sign-in with that scope.
- A project linked to the repository on GitHub (in the repository's **Projects** tab, **Link a project**).

## Features

### Header

- **Project** and the project's title.
- When it was last read: "just now", "3 min", "2 h"; tooltip "Updated at 14:32". Amber when the last refresh failed,
  with "Data from 14:32 · failed at 14:40: …" in the tooltip.
- An arrow to open the project on GitHub (**Open the project on GitHub**) and **Refresh** (a working icon while it
  reads).
- The panel reads the project every 2 minutes while the window is visible, and on **Refresh**.

### Choosing the project and the scope

- When the repository has several open projects, a switch lists their titles. The choice is kept per repository.
- When the project holds items from several repositories: **This repository** / **Whole project**, each with its
  number of items. The choice is kept per repository.

![Project and scope switches with a milestone phase](images/gh-project-scope.png)

### Phase

Shown when the project has an iteration field with a current iteration, or a single-select field named Phase,
Milestone or Sprint (also Jalon or Étape):

- Iteration: its title ("Sprint 14"), its dates (start → end) and the days left ("2 d left"; red at 2 days
  or less, amber before that).
- Single-select field: the phase name ("Milestone Beta"), its position ("2 of 4") and the items done in that phase.
- A progress bar.

### Progress

- **Progress** and the number of items done out of the total.
- A bar split by status, each part in the status's GitHub colour, and a legend: colour, status name and number of
  items.

### Items

- Three groups with a count: **BLOCKED** (red), **IN PROGRESS** (amber), **READY** (blue). Done items and the
  backlog are not listed.
- How statuses are sorted into groups: a red status or one named like "Blocked" is blocked; "Done", "Closed",
  "Completed", "Shipped", "Merged" (or the last status) is done; from the first yellow or orange status, or one named
  like "In progress", "Doing", "Review", up to done is in progress; a blue status or one named like "Ready" or "Todo"
  before that is ready; the rest is backlog. Closed issues and merged pull requests count as done.
- One row per item: a dot in its status colour, the number (blank for drafts), the title (drafts dimmed and in
  italics), and the first assignee (or the value of a field named "Agent"). A click opens it on GitHub.
- When everything is done: **Everything is done**.
- Under the list, a link to the rest on GitHub: "6 in Backlog, on GitHub" (items without a status are counted too).

### Item card

- A type icon (pull request, issue or draft), the number or "draft", the repository when it is a different one,
  and "updated 3 h ago".
- The title, then every field of the project in the project's order (single-select values as coloured chips), or
  just its status ("no status").

![An item card next to the panel, with its project fields](images/gh-project-card.png)

## Settings

No settings window. The choices made in the panel are saved in `~/.config/herdr-app/mods/gh-project/config.json`:

| Setting | Where | Default |
|---------|-------|---------|
| Project shown | project switch, per repository | the first open project |
| This repository / Whole project | scope switch, per repository | This repository |

## Troubleshooting

- **Access to GitHub projects required** (amber): `gh` is signed in without the `read:project` scope. The card shows
  the command `gh auth refresh -h github.com -s read:project` and **Copy the command**. Run it in a terminal, accept
  in the browser, then click **Refresh**.

  ![The "Access to GitHub projects required" card, and the "GitHub signed out" card](images/gh-project-scope-missing.png)
- **GitHub signed out** (amber): "gh is no longer signed in to GitHub on this machine: sign it in again, then
  refresh." **Sign in again** opens a terminal at the bottom of the window with the sign-in command.
- **GitHub is limiting requests** (amber): "Automatic retry every 2 minutes, or with the refresh button." When data
  was already shown, it stays and only the header time turns amber.
- **The project can't be read**: GitHub returned an error; the message follows (hover over it for the full text).
- **The panel does not appear**: the repository is not on github.com, has no open project linked to it, or the
  focused terminal is in another folder. Link the project to the repository on GitHub, then switch terminals or
  refresh Pull requests. The Pull requests panel shows this panel again on returning to a repository known to have a
  project.
- **No phase card**: the project has no iteration field with a current iteration, and no single-select field named
  Phase, Milestone or Sprint.
- **An item is in the wrong group**: groups come from the status names and colours (see [Items](#items)). Rename or
  recolour the status in the project's settings on GitHub.

<!-- IMAGES:
gh-project-panel.png: the Project panel in the right column for a fictive project "Storefront roadmap": phase card "Sprint 14 · 12/08/2026 → 12/21/2026 · 2 d left" in red, project and scope switches, progress "18 / 32 done" with a 5-colour bar and its legend, BLOCKED 1, IN PROGRESS 3, READY 4 rows with assignee chips (fictive logins), footer "6 in Backlog, on GitHub". Pull requests panel visible above.
gh-project-card.png: item card (top left, next to the panel) on issue #212 "Retry failed payments": issue icon, "updated 3 h ago", fields Status (yellow chip In progress), Priority (red chip P1), Size 3, Sprint "Sprint 14".
gh-project-scope.png: crop of the top of the panel with the project switch (two projects) and the "Mobile app" project selected and the scope switch "This repository 9 / Whole project 14", plus a select-field phase "Milestone Beta · 2 of 4 · 5 / 9".
gh-project-scope-missing.png: the amber "Access to GitHub projects required" card with the command box and Copy the command; next to it the "GitHub signed out" card with Sign in again.
-->
