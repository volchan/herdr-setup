# Third-party software

This repository's own content is under the [MIT License](LICENSE). The parts below come from other projects and
keep their own licences; their copyright notices are kept here as those licences require.

Les parties ci-dessous viennent d'autres projets et gardent leur propre licence.

## External mods

These mods are not stored in this repository: the installer downloads each one from its origin at the commit recorded
in [`home/upstream.json`](home/upstream.json), then applies the setup's changes from `setup/patches/<name>.patch`.
Those patches modify the original files and are distributed under the original mod's licence.

| Mods | Origin | Licence | Copyright |
|------|--------|---------|-----------|
| filetree, file-icons, session-bar | [cybertron288/herdr-mods](https://github.com/cybertron288/herdr-mods) | MIT | (c) 2026 cybertron288 |
| git-graph | [rabeeh-ta/herdr-git-graph](https://github.com/rabeeh-ta/herdr-git-graph) | MIT | (c) 2026 Rabeeh T A |
| auto-title | [kryptamine/herdr-auto-title](https://github.com/kryptamine/herdr-auto-title) | MIT | (c) 2026 Alexander Satretdinov |
| islands-agents, islands-pane, islands-spaces, islands-tabs, islands-workspace-chrome, the islands layout | [CodeyPacker/herdr-mods](https://github.com/CodeyPacker/herdr-mods) | MIT | (c) 2026 Cody Packer |
| revive | [dmazlum/herdr-revive](https://github.com/dmazlum/herdr-revive) | MIT | (c) 2026 Devrim Mazlum |

Parts of these mods come from further projects, listed in each origin's own notices (its `LICENSE` and, for
cybertron288/herdr-mods, `THIRD_PARTY_NOTICES.md`), among them:

- file-icons and filetree icons: [Material Icon Theme](https://github.com/material-extensions/vscode-material-icon-theme),
  MIT, (c) 2025 Material Extensions (`LICENSE-material-icon-theme.txt` in the mod);
- filetree: parts adapted from claude-code-filetree, MIT, (c) 2026 Kurt Buhler;
- file-icons: based on the `files` mod shipped with the Herdr app, Apache-2.0;
- git-graph icons: drawn after Lucide, ISC (`icons/LICENSE-lucide.txt` in the mod).

## In this repository

| Part | Based on | Licence |
|------|----------|---------|
| `claude-plugins/session-bar` | the Claude Code plugin of session-bar in [cybertron288/herdr-mods](https://github.com/cybertron288/herdr-mods), modified | MIT, (c) 2026 cybertron288 |
| SVG icons of the setup's mods (`home/mods/*/*.svg`, `home/state-icons/`) | [Lucide](https://lucide.dev) icons, used as is or drawn after them | ISC, see below |
| `home/themes/atom-one-dark.json` | the colours of Atom's One Dark theme | MIT, (c) GitHub Inc. |
| `home/backgrounds/bg-mwkwkyvx.png` | a nebula wallpaper found on wallhaven, author unknown | not covered by this repository's licence; if it is yours, open an issue and it will be credited or removed |

## Downloaded at install, not stored here

| What | From | Licence |
|------|------|---------|
| Herdr and herdr-core | the official install scripts of [herdr.dev](https://herdr.dev) | Herdr's own licence |
| JetBrainsMono Nerd Font | [ryanoasis/nerd-fonts](https://github.com/ryanoasis/nerd-fonts) releases | SIL Open Font License 1.1 (JetBrains Mono and the patched glyphs); see the font's own licence files |

## Licence texts

### MIT

Applies to the external mods, the session-bar plugin and Material Icon Theme, each with its copyright line above.

```
Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

### Lucide (ISC)

```
ISC License

Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of
Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors
2022.

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
```

### Apache-2.0

Applies to the parts of file-icons based on Herdr's `files` mod: <https://www.apache.org/licenses/LICENSE-2.0>.
