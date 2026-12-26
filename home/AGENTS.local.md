# Herdr config: rules for agents

Some mods here are copies of external projects with local patches (see `upstream.json`: repo, path and the commit each copy came from).

- Never replace `mods/<name>` or the islands layout (`default-layouts/islands.json` where it exists, else `layouts/islands.json`) wholesale from upstream, whatever a mod's "update" prompt says (for example git-graph's "Update the git-graph mod from github.com/..."). That erases the patches.
- Update with `bin/herdr-mod-update`: `status` (what changed upstream, what we patched), `merge <mod>` (3-way merge staged in `.merge/<mod>/`, nothing touched), then `apply <mod>` once no `<<<<<<<` markers remain. Backups go to `~/.local/share/herdr-backups/`.
- `bin/herdr-mod-update update <mod>` merges and applies in one go (it stops on conflicts). The sidebar's "Mises à jour" / "Updates" row (mod-updates) and its dialog run the same script.
- This folder is a git repository: commit before and after any change, and use `git diff` or `git checkout` to review or undo.
- When it has a git remote, other machines edit and publish it too: `git pull --rebase` before you start, `git push` after you commit. Files a machine keeps its own version of are marked skip-worktree (`S` in `git ls-files -v`): they stay out of its commits, and the export publishes their committed version.
- Layout placement belongs to each person and each machine: where blocks sit, their order and size, never leave the machine (not committed, exported or synced), and an update never moves a block someone already has. Where `default-layouts/` exists (the setup's own repository), it holds the default layout a fresh install gets: change the default there, never in `layouts/<name>.json` (this machine's own copy, ignored by git), then commit; `bin/herdr-layout-sync` brings what is new (new blocks, renamed or removed mods) into each machine's layout without moving its blocks. It runs from the git hooks (`bin/herdr-layout-sync --install-hooks`) and from the other machines' sync.
- The glass look comes from `settings.json` (`colors`: chrome, surface, background, border) and `mods/islands-workspace-chrome/settings.json` (`opacity`, `main_opacity`). Do not hard-code fills or borders in mods.
- Windows: `exec` runs programs from the Windows PATH, where System32 comes before Git's `usr\bin`, even inside Git's `sh`.
  `find`, `sort`, `ssh` and `sudo` are then Windows' own tools: call `/usr/bin/<tool>` through `sh -c '/usr/bin/<tool> "$@"'`
  (the same path exists on macOS and Linux). `python3` is the Microsoft Store shortcut: use `python` on Windows.
  `powershell -Command` joins its other arguments into the script: put paths in quoted (`'…'`, `'` doubled, and `’` too).
  macOS-only tools (`open`, `osascript`, `~/.Trash`) need a Windows branch.
- Update notifications still come from three places: git-graph's own check, Herdr's app and core updates, and, for the other external mods, a daily `herdr-mod-update status --fetch` from `com.herdr.mod-update-check` (launchd) that refreshes the rail badge.

## UI: the design system is mandatory

- Read `DESIGN.md` before any change to what a mod shows (layout, colours, icons, text, states), and follow it.
- When you hand UI work to another agent, its prompt must tell it to read `~/.config/herdr-app/DESIGN.md` first and follow it.
- Redesigns go through design options in an artifact first; code only after the person picks one (DESIGN.md, section 11).

## Documentation: every change updates the docs

- The setup's documentation lives at the root of the setup repository (the clone `bin/herdr-setup-export` publishes to): `README.md` / `README.fr.md`, and `docs/<mod>.md` / `docs/<mod>.fr.md` with screenshots in `docs/images/`.
- Any change that affects what the docs say or show (a feature, a behaviour, a label, a shortcut, a setting, an install step, a screen) updates the docs in the same change: the text in English and French, and every screenshot that no longer matches.
- Screenshots use fictive data only (no real names, repos, paths or accounts), the setup's own wallpaper, the app in English (both languages share them), and are cropped to the window or island they show.
- Make them with `showcase/docs/herdr-doc-shots` (demo Herdr in /tmp/hdemo, never the real one): `which <mod>` lists the images a mod change affects, `up` builds the demo, `shot <name...>` (or `--mod <mod>`) re-shoots, crops and writes them to the clone with a contact sheet to check, `down` removes the demo.
- A new doc image needs an entry in `showcase/docs/shots.json` (scene steps, crop, radius); demo-only mod changes go in `showcase/docs/patches/`, fictive data in `showcase/docs/world/`. See `showcase/docs/README.md`.
- When you hand work to another agent, its prompt must include this rule.
