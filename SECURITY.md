# Security policy

[Français](SECURITY.fr.md)

## Supported version

Only the **latest release** (the newest `vYYYY.M.D.N` tag) gets fixes. Installs check for updates on their own every
10 minutes, so a fix reaches them as a new release; there are no patches for older versions.

## Reporting a vulnerability

Report it privately, never in a public issue, discussion or pull request:

1. open the repository's **Security** tab, then **Report a vulnerability**
   ([direct link](../../security/advisories/new)): only the maintainer sees the report;
2. say what is affected (installer, update check, a mod, a script, the Windows core guard…), the setup version
   (`VERSION` in the clone or `"version"` in `~/.config/herdr-app/setup.json`), the system, the steps to reproduce and
   the impact;
3. leave real secrets out (tokens, calendar addresses, host names): describe them instead.

Reports in English or French are welcome. This is a personal project maintained on a best-effort basis: the report is
acknowledged, then fixed in a release; the advisory is published once installs have the fix, crediting the reporter
unless they prefer otherwise.

**Out of scope**: Herdr itself (report it to the Herdr project) and the external mods (report it to their origin, listed
in [THIRD_PARTY.md](THIRD_PARTY.md); here too when the setup's changes to them are involved).

## How releases are protected

- Each release is a commit tagged `vYYYY.M.D.N`; the tag is signed with the setup's SSH key.
- At install, the allowed signer (`setup/allowed_signers`) is kept in the Herdr folder. An update is refused when the
  newest tag is not signed by that key, does not point to the published branch, or is not newer than the installed
  version (no downgrade or replay).
- So a commit that reaches the repository without a signed release (a merged pull request, a compromised account
  without the key) is never installed as an update. Pull requests are imported by the maintainer and published in a
  signed release (see [CONTRIBUTING.md](CONTRIBUTING.md)).
- External mods are downloaded at the exact commit recorded in `home/upstream.json`, then patched; a newer upstream
  commit is never taken silently.
