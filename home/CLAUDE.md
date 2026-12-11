# Herdr config: rules for agents

Some mods here are copies of external projects with local patches (see `upstream.json`: repo, path and the commit each copy came from).

- Never replace `mods/<name>` or `layouts/islands.json` wholesale from upstream, whatever a mod's "update" prompt says (for example git-graph's "Update the git-graph mod from github.com/..."). That erases the patches.
- Update with `bin/herdr-mod-update`: `status` (what changed upstream, what we patched), `merge <mod>` (3-way merge staged in `.merge/<mod>/`, nothing touched), then `apply <mod>` once no `<<<<<<<` markers remain. Backups go to `~/.local/share/herdr-backups/`.
- `bin/herdr-mod-update update <mod>` merges and applies in one go (it stops on conflicts). The sidebar's "Mod updates" row and dialog run the same script.
- This folder is a git repository: commit before and after any change, and use `git diff` or `git checkout` to review or undo.
- The glass look comes from `settings.json` (`colors`: chrome, surface, background, border) and `mods/islands-workspace-chrome/settings.json` (`opacity`, `main_opacity`). Do not hard-code fills or borders in mods.
- Update notifications still come from three places: git-graph's own check, Herdr's app and core updates, and a daily macOS notification from `com.herdr.mod-update-check` (launchd) for the other external mods.
