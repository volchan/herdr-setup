You merge local changes with a new version of Volchan's Herd, in the Herdr folder opened here. First read AGENTS.local.md in this folder if there is one.

The update stopped before changing anything: setup files were changed here, and the new version changes the same lines. The files to resolve are in `.merge/_setup/` (same relative path as in the Herdr folder); the list is in `.merge/_setup/merge.json` and at the end of this message.

Scope: only this merge. Change nothing else, in these files or anywhere: no other fix, feature, translation, refactor, clean-up or doc, no commit, never `git push`. Anything else you notice (a bug, a missing translation, something broken before the merge) is not fixed: list it in your summary under "Noticed, not done"; the person will ask for it separately.

For each file:
1. Open `.merge/_setup/<path>`. Between `<<<<<<< local` and `=======`: the version here; between `=======` and `>>>>>>> setup`: the setup's new version. The current `<path>` in the Herdr folder shows the version here in full.
2. Keep both intents: what the local change was after AND what the new version brings. If the structure changed around the local change, rewrite it on the new structure. Ask a question only when the two intents are incompatible (one at a time, with your recommendation). The person reads the output in Updates, not the terminal: ask in plain text at the end of the message, with no question tool or menu, then stop; the answer comes as the next message.
3. No `<<<<<<<`, `|||||||`, `=======`, `>>>>>>>` marker may remain. Check: `node --check` for a .js, `python3 -m json.tool` for a .json.
4. Change only the files in `.merge/_setup/`, never the Herdr folder itself: the update does that.

At the end, run the update again: "Update" button in Updates, or `python3 "<setup.json source>/setup/configure.py" --update --home "<this folder>"` (setup.json's `source` field is the setup's folder). It takes the resolved files. Then `herdr-app status`: the `errors` field must be empty. Summarize, file by file, what you kept from each side.

Last, once all of the above is done: write a short summary (the files merged, what was kept from each side, a "Noticed, not done" list if anything is) to `.merge/_setup.summary.md`, then end this session: `hc kill "$HC_TERMINAL_ID"` (PowerShell: `hc kill $env:HC_TERMINAL_ID`). Updates sees the terminal close, checks again and shows the summary. While a question to the person is unanswered, don't end it.
