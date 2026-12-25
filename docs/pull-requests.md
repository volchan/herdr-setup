# Pull requests

[Français](pull-requests.fr.md)

The Pull requests panel lists the open pull requests of the current repository: the user's own, with their CI,
reviews and merge state, and those awaiting the user's review. Hovering over a pull request shows the details:
checks, reviewers, comments, and buttons to approve, reject, merge or turn on auto-merge. It works with GitHub (through
`gh`) and Azure DevOps (through `az`), on this computer or on a remote machine.

![The Pull requests panel](images/pull-requests-panel.png)

## Where to find it

- **The Pull requests panel**: in the right column of the islands layout, under the timesheet and above the GitHub
  project panel. It can be dragged by its header to the other side column.
- It follows the current terminal: the folder of the focused pane of the active tab (or the space's folder), on
  the space's machine. Switching to a terminal in another repository reloads the list.
- **The hover card**: hover over a pull request row for a moment. The card opens to the left of the panel.

## Requirements

- **git** on the space's machine, and **Python 3** on this computer (`python3`; `python` on Windows).
- The repository's `origin` remote on GitHub or Azure DevOps.

**GitHub**: the GitHub CLI, signed in.

```sh
brew install gh                    # macOS; Windows: winget install GitHub.cli; Linux: see cli.github.com
gh auth login -h github.com -s read:project
```

The Volchan's Herd window offers **Connect GitHub** while `gh` is not signed in; it runs the same command in a
terminal at the bottom of the window. The `read:project` scope is for the [GitHub project](gh-project.md) panel.

**Azure DevOps**: the Azure CLI with its DevOps extension, signed in.

```sh
brew install azure-cli             # macOS; Windows: winget install Microsoft.AzureCLI; Linux: see learn.microsoft.com/cli/azure
az extension add --name azure-devops
az login
```

Remotes recognised: `git@ssh.dev.azure.com:v3/org/project/repo`, `https://dev.azure.com/org/project/_git/repo`
and `https://org.visualstudio.com/project/_git/repo`.

## Features

### Header

- **Pull requests**, then the repository (`owner/repo` on GitHub, `project/repo` on Azure DevOps).
- When the list was last read: "just now", "3 min ago", "2 h ago". Tooltip "List from 14:32". Amber when the last
  refresh failed, with " · failed at 14:35" in the tooltip.
- A refresh button (showing a working icon while it reads).
- The list is read every minute while the window is visible, when the refresh button is clicked, and after each
  action.

### My PRs

- **MY PRS** with a count. When empty: **No open PR**.

### To review

- **TO REVIEW** with a count, and a switch on the right:
  - **Assigned** (default): "Only the PRs where my review is requested, for this space";
  - **All**: "Every open PR in the repository, for this space". The section is then called **OTHER PRS**.
  - The choice is kept per space.
- Sorted by urgency: new commits since the user's vote first, then PRs not yet voted on, then waiting, rejected and
  approved.
- When empty: **Nothing to review**.

### Rows

One line per pull request. A click opens it in the browser.

- A **CI state** icon, with the tooltip **CI passed**, **CI failed**, **CI running**, **CI queued**, **CI expired** or **No
  CI**.
- The number (`#148`) and the title. Drafts are dimmed and in italics.
- Marks on the right, each with a tooltip:

  | Mark | Meaning |
  |------|---------|
  | red triangle | **Conflict with the target branch** |
  | amber speech bubble and a number | "2 unresolved comments" (Azure DevOps) |
  | accent merge icon (own PR) | **Auto-merge on** / **Auto-complete on** |
  | amber **new** pill | **New commits since my vote** |
  | amber eye | **My review is requested** |
  | vote icon | own PR: **Approved**, **Rejected**, **Waiting**, **Review pending**; others: "My vote: approved", "My vote: rejected", "My vote: waiting for the author" |
  | round avatar (others' PRs) | the author's initial; tooltip: the author |

### The hover card

Opens after a short hover, stays open while the pointer is on it, and closes when the pointer leaves or the list
scrolls.

- **Header**: on the user's own PR, a **My PR** badge and `#148 · feat/checkout-retry → main`. On others: the author, the
  number and **Review requested** (amber) or **Someone else's PR**.
- **Title**, then chips: when it was opened ("2 h ago"), **Auto-merge** / **Auto-complete**, **Conflict**, "2
  unresolved", **Draft**, and the review state (**Approved**, **Waiting**, **Rejected**, **To approve**, or **New
  review** when the user's review is requested again). "Auto-merge turned on by alex" when someone else turned it on.
- Others' PRs: the branch and its target.
- **CI**: the summary, then one line per check with its state (**Expired** for an expired build). A check with a
  link opens its build (**Open this build**). No check: **No build**.
- **Reviewers**: "1/2 approved", then each reviewer, **required** or **optional**, and their vote: approved,
  rejected, waiting for the author, commented, not voted. No reviewer: **No reviewer**. GitHub reviewers always
  show as optional.
- **Comments** (Azure DevOps, own PRs): "2 unresolved" and the first three threads, author, text and file.

![Hover card of the user's own pull request, next to the panel, with checks, reviewers and merge buttons](images/pull-requests-card-mine.png)

### Merging (own PRs, or any PR for repository administrators)

Not offered on drafts.

- **Mode**: the merge methods the repository allows: **Merge**, **Squash**, **Rebase**, and **Semi-linear** on
  Azure DevOps. The tooltip says where the list comes from: "Modes allowed by the repository", "Modes allowed by the
  rule on main", or "No rule on main: Azure accepts every mode".
- **default** next to the mode picked by default, or **Set as default** to make the selected one the default for
  every PR.
- When auto-merge is on, the picker is replaced by "Auto-merge with Squash".
- Buttons:
  - **Auto-merge** (GitHub) / **Auto-complete** (Azure DevOps): merges by itself once the checks and reviews pass.
    When on: **Cancel auto-merge** / **Cancel auto-complete**.
  - **Merge** (GitHub) / **Complete** (Azure DevOps): the first click turns it into a red **Confirm?** for
    5 seconds; a second click merges. It is disabled, with the reason in a tooltip, when "The CI failed", "The CI
    expired: run it again", "The CI is running", "The CI is waiting to start" or "The PR isn't approved yet".
  - While an action runs, its button shows a working icon.

![The red Confirm? button, shown with auto-merge on](images/pull-requests-confirm.png)

### Voting (others' PRs)

- **My vote**: approved, rejected, waiting for the author, or not voted yet.
- **Approve** (green), **Reject** (red; on GitHub it requests changes), **Withdraw my vote** (Azure DevOps only).
- If the PR received new commits since the card was shown, the vote is refused: "The PR has received new commits
  since it was shown: refresh, then review it again".
- A failed action shows its reason in red under the buttons. A successful one updates the row immediately, then
  the list is read again.

![Hover card of a PR to review, next to the panel, with Approve and Reject](images/pull-requests-card-review.png)

### Squash-merged branches

With this mod installed, [branch clean-up](branch-cleanup.md) asks for the last 200 merged pull requests of the
repository: a local branch whose pull request was merged with the same last commit counts as safe, even after a
squash merge.

## Settings

There is no settings window; the choices made in the panel are saved in
`~/.config/herdr-app/mods/pull-requests/config.json`:

| Setting | Where | Default |
|---------|-------|---------|
| Default merge method | **Set as default** in a hover card | squash (or the first method the repository allows when squash is not allowed) |
| To review: Assigned or All | the switch in the panel, per space | Assigned |

## Troubleshooting

- **No folder**: the focused terminal has no folder. **No git repository**: its folder is not in a git repository,
  or the repository has no `origin` remote.
- **Remote not recognised (GitHub or Azure DevOps expected)**: `origin` points to a different host.
- **gh not signed in: gh auth login**: run `gh auth login -h github.com -s read:project` (or **Connect GitHub** in
  the Volchan's Herd window), then refresh.
- **az not signed in: az login**: run `az login`, then refresh. Also check `az extension add --name azure-devops`.
- **gh not found** / **az not found**: install the CLI (see [Requirements](#requirements)). On macOS, Herdr finds
  tools installed with Homebrew.
- **GitHub paused** (amber): "API limit reached, automatic retry every minute." GitHub limits the number of
  requests per hour. The last list stays below ("List shown: 5 min ago") and the panel recovers by itself.

  ![The amber "GitHub paused" card above the last list](images/pull-requests-rate-limit.png)

- **Refresh failed** (red) with a message: the previous list stays below it and the header time turns amber.
  Click refresh after fixing the cause.
- **GitHub doesn't allow withdrawing a vote**: only Azure DevOps has **Withdraw my vote**.
- **No merge method allowed on this repository** / **No merge strategy allowed on this branch**: the repository or
  branch rule allows no method the panel can use; merge from the website.
- **Merge is greyed out**: hover over it to see the reason (CI failed, running or expired, or not approved yet). Turn on
  **Auto-merge** to merge as soon as it passes.
- **Loading…** for a long time: large Azure DevOps projects take longer the first time; a load stuck for more than
  30 seconds is retried.

<!-- IMAGES:
pull-requests-panel.png: the Pull requests panel in the right column for a fictive repo "acme/acme-web": MY PRS 3 (one CI passed + approved, one CI running, one draft in italics with a conflict mark, one with the auto-merge icon), TO REVIEW 3 with Assigned selected (an eye "requested", a "new" pill, one approved), author avatars. Header "just now".
pull-requests-card-mine.png: hover card on your PR #148 "Add retry banner to checkout": My PR badge, branch feat/checkout-retry → main, chips (2 h ago, To approve), CI section with build passed, e2e running, lint failed; Reviewers 1/2 approved (fictive logins); Mode picker merge / squash / rebase with squash selected and "default"; Auto-merge button and a greyed Merge (tooltip not shown).
pull-requests-confirm.png: crop of the reviewers and the buttons with auto-merge on ("Auto-merge with Squash", "Cancel auto-merge") and the red "Confirm?" button.
pull-requests-card-review.png: hover card on someone else's PR #147 "Search: typo tolerance": author avatar, "Review requested" badge, "New review" chip, branch → main, CI passed, My vote "not voted yet", Approve and Reject buttons. No Azure DevOps variant.
pull-requests-rate-limit.png: the amber "GitHub paused" card above a kept list, header time in amber (tooltip not shown); the card reads "List shown: just now".
-->
