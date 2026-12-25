# Branch clean-up

[Français](branch-cleanup.fr.md)

A dialog that deletes, in one go, what a repository no longer needs: its other worktrees, its local branches already
merged into the default branch, and those whose remote branch was deleted (often after a pull request was merged).
What is safe starts checked; what could lose work starts unchecked and says why. Nothing is deleted before a recap,
and remote branches are never touched. It is part of the base setup.

![The Clean up branches dialog on a repository, with its three sections](images/branch-cleanup-list.png)

## Where to find it

Right-click a space in the rail or the spaces list: **Clean up branches…** is in the
[space menu](islands.md#right-click-menus), after the worktree items, when the space's folder is in a git repository.
The dialog works on that space's repository, on its machine (this computer or a remote one).

## Requirements

- git on the space's machine.
- For squash-merged pull requests: the optional [Pull requests](pull-requests.md) mod (`gh` for GitHub, `az` for
  Azure DevOps). Without it, those branches stay unchecked (see [below](#safe-or-not)).

## The list

When it opens, the dialog fetches from `origin` (`git fetch --prune`, 20 seconds at most), then reads the repository.
The line under the title says how many items are selected and how many were left out because something could be
lost. The time of the last fetch is on the right, with **Fetch** to fetch and read again.

Three sections, each with its count and **Select all safe** (or **Clear** when they are all checked):

- **Worktrees**: the repository's other checkouts, with their folder. A worktree whose folder is already gone is
  shown as "folder already gone, git still lists it" with **Forget it**.
- **Merged into main** (the default branch's name): local branches whose last commit is in the default branch.
  **Remote kept** means the branch is still on the remote: only the local one goes.
- **Remote branch deleted**: local branches that tracked a remote branch which no longer exists.

Each row shows the last commit's age on the right. Click a row to check or uncheck it. **Enter** moves on, like
**Delete N…**: the list itself never deletes anything.

The default branch is `origin/HEAD`, else the first of `origin/main`, `origin/master`, `main` and `master`. Without
one, merged branches can't be told and the section says so.

### Safe or not

Checked from the start (nothing is lost):

- a merged branch: its commits are in the default branch;
- a branch whose remote branch was deleted, when none of its commits is missing from the remote and the default
  branch, or when its pull request was merged with the same last commit (**Pull request merged**: the usual case of a
  squash merge);
- a clean worktree, with no space open on it (removing a worktree keeps its branch);
- a worktree whose folder is already gone.

Unchecked, tinted amber, with a label that says why:

- **N uncommitted changes**: the worktree has changes that would be lost;
- **Open in a space**: a space shows that worktree (its name in the tooltip); deleting it closes the space;
- **N commits only here**: commits that exist on no remote branch and not in the default branch (a branch deleted on
  the remote without its pull request being seen as merged, or a detached worktree with commits of its own).

A **locked** worktree is shown greyed out and can't be checked (the lock's reason is in the tooltip).

Never listed: the branch checked out in the space, the default branch, and every branch checked out in a worktree (git
refuses to delete them; remove the worktree first, then **Scan again**). Remote branches are never deleted.

## The recap

![The recap before deleting, with a worktree checked despite its changes](images/branch-cleanup-confirm.png)

**Delete N…** reads everything again first. An item that changed since the list was read (a new commit, new
changes, a space opened on it) is left out of the batch and named in an amber card: go back to the list to check it
again.

The recap groups what will happen: worktrees removed with their folders, worktrees forgotten, local branches deleted.
Each item checked despite a warning gets a red card saying what is lost (uncommitted changes, commits that exist only
there, the space that closes). **Delete N** (or **Enter**) runs it; **Back** (or **Esc**) returns to the list with the
choices kept.

In order: the spaces open on checked worktrees close (their terminals stop first), the worktrees are removed (forced
only when their changes were accepted), git forgets the missing folders (`git worktree prune`, which forgets every
missing worktree, checked or not: only git's records go), then the branches are deleted.

## The result

![The result, with one item that could not be deleted](images/branch-cleanup-result.png)

The dialog then says how many items were deleted. Each failure has its own red card with the reason (git's message in
the tooltip), and what was deleted is listed under it. **Scan again** reads the repository again: a branch that was
checked out in a removed worktree shows up then.

## Known issues

- Only the `origin` remote is fetched and read.
- Pull requests: only the last 200 merged ones are asked. An older squash-merged branch stays unchecked with
  "commits only here".
- A worktree with submodules is not removed (git refuses without forcing, and forcing could lose submodule commits
  that were never pushed): remove it from its own space menu (**Remove the worktree**), which checks them.

## Troubleshooting

- **"Remote not reached"**: the fetch failed or took more than 20 seconds (offline, a credential prompt, a VPN). The
  list comes from the last fetch; **Fetch** tries again.
- **"Pull requests not checked"**: the Pull requests mod isn't installed, or `gh` / `az` failed (not signed in,
  GitHub limiting requests). Squash-merged branches stay unchecked; check them by hand if their pull request was
  merged.
- **"The space's terminals haven't stopped yet"**: a program in the space didn't stop within 10 seconds. **Scan
  again** in a moment.
- **"The worktree is locked"**: unlock it (`git worktree unlock <path>`) in its space, then clean up again.

<!-- IMAGES:
branch-cleanup-list.png: the dialog (640 wide) on the demo repo acme-shop: header with the eraser tile, "Clean up branches", accent line "acme-shop: 5 selected, 3 left out because something could be lost", "fetched 2 min ago" and Fetch; Worktrees: feat-billing (Merged into main, Open in a space, amber, unchecked), spike/search (2 uncommitted changes, amber, unchecked), spike/graphql (folder already gone, Forget it, checked); Merged into main: chore/old-deps (Remote kept), feat/checkout, fix/cart-quantities, all checked; Remote branch deleted: feat/promo-codes (Pull request merged, checked), feat/legacy-export (1 commit only here, amber, unchecked); the "Never listed" line; footer Cancel and red Delete 5….
branch-cleanup-confirm.png: the recap with spike/search checked by hand: red trash tile, "Delete 6 items in acme-shop?", red line "1 of them loses work that exists nowhere else"; Remove 1 worktree and its folder (spike/search), Forget 1 worktree whose folder is already gone (spike/graphql), Delete 4 local branches; red card "spike/search: 2 uncommitted changes will be lost"; "Remote branches stay as they are"; footer "Esc back to the list", Back, solid red Delete 6.
branch-cleanup-result.png: the result with one fictive failure: "5 of 6 deleted in acme-shop" (warning mark), red card "spike/graphql wasn't removed" / "The worktree is locked: unlock it in its space, then clean up again", Deleted list; footer Scan again and Close.
-->
