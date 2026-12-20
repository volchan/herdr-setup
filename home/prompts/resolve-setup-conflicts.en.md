You merge local changes with a new version of Volchan's Herd, in the Herdr folder opened here. First read AGENTS.local.md in this folder if there is one.

The update stopped before changing anything: setup files were changed here, and the new version changes the same lines. The files to resolve are in `.merge/_setup/` (same relative path as in the Herdr folder); the list is in `.merge/_setup/merge.json` and at the end of this message.

For each file:
1. Open `.merge/_setup/<path>`. Between `<<<<<<< local` and `=======`: the version here; between `=======` and `>>>>>>> setup`: the setup's new version. The current `<path>` in the Herdr folder shows the version here in full.
2. Keep both intents: what the local change was after AND what the new version brings. If the structure changed around the local change, rewrite it on the new structure. Ask a question only when the two intents are incompatible (one at a time, with your recommendation).
3. No `<<<<<<<`, `|||||||`, `=======`, `>>>>>>>` marker may remain. Check: `node --check` for a .js, `python3 -m json.tool` for a .json.
4. Change only the files in `.merge/_setup/`, never the Herdr folder itself: the update does that.

At the end, run the update again: "Update" button in Updates, or `python3 "<setup.json source>/setup/configure.py" --update --home "<this folder>"` (setup.json's `source` field is the setup's folder). It takes the resolved files. Then `herdr-app status`: the `errors` field must be empty. Summarize, file by file, what you kept from each side.
