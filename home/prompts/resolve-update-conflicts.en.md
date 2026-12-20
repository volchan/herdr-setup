You resolve the update conflicts of Herdr mods in ~/.config/herdr-app. First read AGENTS.local.md in that folder (this config's rules): never overwrite a mod or a layout with the GitHub version, our patches must survive.

The list of conflicting mods is at the end of this message. Handle them one by one, in order, and move to the next one only once the previous one is applied and checked. Ask the person a question only when two intents are incompatible and you cannot decide (one question at a time, with your recommendation).

For each mod `<mod>` (a name `layout:islands` means layouts/islands.json):
1. Starting point: `git status` must be clean (otherwise commit `git -c user.name=herdr-local -c user.email=herdr@local commit -am "wip"`). `bin/herdr-mod-update details <mod>` shows the upstream commits and their effect on each file.
2. Our intents: compare our version with the base: `bin/herdr-mod-update merge <mod>` prepares .merge/<mod>/ (nothing is touched), then read the `git diff` between the base (upstream.json, `~/.cache/herdr-upstream/`) and our file. Read progress.md and decision.md (if they exist) again to know why each patch exists (glass fill, opacity, 13 px titles, buttons, reading the Claude account, etc.). Lose none of these behaviours.
3. Resolution: in .merge/<mod>/, open each file containing `<<<<<<<` (ours = our patches, upstream = what is new). Keep the upstream behavior (fixes, new features) AND our patches. If the upstream code changed the structure around one of our patches, rewrite the patch on the new structure. No comments in the code. No `<<<<<<<`, `=======`, `>>>>>>>` marker may remain. A `<path>.CONFLICT` file flags a file deleted on one side and changed on the other: keep or delete that file as the case requires, then delete the `.CONFLICT` note.
4. Check before applying: `node --check` on each resolved .js; for a layout, `python3 -m json.tool`.
5. Apply: `bin/herdr-mod-update apply <mod>` (backup, copy, updates the base in upstream.json, commit). It refuses while markers remain.
6. Visual check: `herdr-app status` (the `errors` field must be empty), then `herdr-app shot /tmp/<mod>.png` and look at the capture: the mod's area must have the same glass and the same fonts as the other panels. If it breaks, `git revert` the commit and explain why.

At the end:
- Record the update in progress.md, and in decision.md if you chose between two behaviours.
- Run `bin/herdr-mod-update status`: the mods handled must no longer show as needing an update.
- Sum up in a few lines: mod by mod, what comes from upstream, what you kept of our patches, what you could not check.
