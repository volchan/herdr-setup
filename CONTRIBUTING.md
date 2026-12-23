# Contributing to Volchan's Herd

[Français](CONTRIBUTING.fr.md)

Bug reports, ideas, documentation fixes and pull requests are welcome, **in English or in French**.

- **Questions and ideas to discuss**: [Discussions](../../discussions).
- **Bugs and feature or mod requests**: [Issues](../../issues/new/choose), with the forms provided.
- **Security problems**: never in a public issue; see [SECURITY.md](SECURITY.md).
- Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## How a pull request gets in

Installs only accept **signed releases**: each version is a commit tagged `vYYYY.M.D.N`, and the tag is signed with
the setup's key. A commit merged on GitHub has no signed tag, so every install would refuse the next update check.
That is why **pull requests are never merged on GitHub**. Instead:

1. The maintainer reviews the pull request here, as usual.
2. Once it is ready, the change is imported into the setup's source, with its author credited as co-author.
3. The next release publishes it, and its release notes credit the author.
4. The pull request is closed with a comment naming that release.

Nothing is lost: the change lands as written (or with the fixes agreed in the review).

## Where to change what

| To change | Edit |
|-----------|------|
| A mod made for this setup (calendar-day, containers, devpod-controls, gh-project, mod-updates, port-forward, pull-requests, stats-panel, timesheet, volchan-herd, islands-changes, islands-menu, islands-toast, …) | `home/mods/<mod>/` |
| Keys, settings, theme, helper scripts | `home/keys*.json`, `home/settings.json`, `home/themes/`, `home/bin/` |
| The installer and updates | `setup/configure.py`, `setup/i18n/`, `setup/mods.json`, `install.sh`, `install.ps1` |
| Documentation | `README.md` / `README.fr.md`, `docs/<mod>.md` / `docs/<mod>.fr.md`, `INSTALL.md` |
| The Claude Code session-bar plugin | `claude-plugins/session-bar/` |

Not by hand:

- **External mods** (filetree, file-icons, session-bar, git-graph, auto-title, revive, the islands-agents, islands-pane,
  islands-spaces, islands-tabs and islands-workspace-chrome mods, and the islands layout) are not stored here: they are
  downloaded from their origin (`home/upstream.json`) and patched with `setup/patches/`. Fix a problem in the original
  project, or open an issue here when it comes from the setup's changes.
- `VERSION`, `CHANGELOG*.md`, `setup/source` and `setup/patches/` are written at each release.
- `setup/allowed_signers` holds the release key: never changed by a pull request.
- Files named `i18n.js`, `dialog.js`, `drag.js`, `ssh.js` or `setup.js` inside a mod are copies of one shared helper.
  A change to one of them is fine in a pull request: the maintainer applies it to the original and every copy.

## Rules for a change

- **Design**: anything a mod shows follows [`home/DESIGN.md`](home/DESIGN.md) (theme tokens, Lucide icons, no emoji,
  states, wording).
- **Both languages**: every text a mod shows lives in its `i18n/en.json` and `i18n/fr.json` (same keys); installer
  messages in `setup/i18n/`. French uses neutral forms (never "tu"), English avoids "you"/"your" in the interface.
  "Volchan's Herd" is never translated.
- **Docs in the same change**: what changes a feature, a label, a setting or an install step updates the docs in
  English and French. Screenshots use fictive data only; say in the pull request which ones no longer match, the
  maintainer re-shoots them.
- **Check it**:
  - `herdr-app check ~/.config/herdr-app/mods/<mod>` passes for each changed mod (test the change in the installed
    copy, where Herdr reloads it live, then copy it to `home/mods/<mod>/`);
  - `python3 setup/configure.py --demo` passes after an installer change (Windows: `python`);
  - scripts with a `--demo` self-check still pass it;
  - try it in Herdr, on each system the change touches (macOS, Linux, Windows) when possible.
- **No personal data**: no real names, e-mail addresses, home paths, hosts, tokens or calendar addresses, in code,
  docs, screenshots or commit messages.
- **Commits**: [Conventional Commits](https://www.conventionalcommits.org) in English, without gitmoji
  (`fix(calendar-day): keep the last events when offline`).

## For the maintainer

- `herdr-setup-import-pr <number>` (in the source's `bin/`) shows where each file of the pull request goes and whether
  it applies; nothing changes. It refuses unsafe paths, generated files and external mods, and lists what is left to
  do by hand: binary files (screenshots are re-shot) and helper copies (changed in the source's `lib/`).
- `herdr-setup-import-pr <number> --apply`: `home/<path>` is committed in the source as `<path>`, with each contributor
  as `Co-authored-by: Name <login@users.noreply.github.com>` and the subject `<title> (#<number>, thanks @<login>)`;
  root files go to the publish clone, uncommitted.
- `herdr-setup-export --push` publishes the next signed release, whose notes carry that subject.
- `herdr-setup-import-pr --close <number> v<version>` closes the pull request with a comment naming the release.
