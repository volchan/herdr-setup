<!-- English or French welcome. / Français ou anglais, au choix. -->
<!-- Pull requests are not merged on GitHub: once approved, the change is imported and published in the next signed release, then this pull request is closed with a comment naming that release (see CONTRIBUTING.md). -->

## What and why



## How it was tested

Systems: <!-- macOS / Linux / Windows -->

## Checklist

- [ ] Changes only setup-owned files (`home/mods/<mod>/`, `home/bin/`, `docs/`, `setup/`, `install.*`…), not external mods, `setup/patches/`, `VERSION` or `CHANGELOG*`
- [ ] Follows `home/DESIGN.md` (theme tokens, Lucide icons, no emoji, states, wording)
- [ ] Every text shown is in both `i18n/en.json` and `i18n/fr.json` (installer: `setup/i18n/`); French without "tu", English without "you"/"your" in the interface
- [ ] Docs updated in English and French (`README*`, `docs/<mod>.md` and `.fr.md`); screenshots that no longer match are listed here
- [ ] `herdr-app check ~/.config/herdr-app/mods/<mod>` passes for each changed mod
- [ ] `python3 setup/configure.py --demo` passes (installer changes), and the `--demo` of any changed script
- [ ] No personal data (real names, e-mail addresses, home paths, host names, tokens, calendar addresses)
- [ ] Commits follow Conventional Commits, in English, without gitmoji
