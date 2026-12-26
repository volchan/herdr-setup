# Herdr setup: design system

Every mod in this setup follows this file. Read it before touching any UI, and give it to any agent you hand UI work to.
Values come from the mods as they are (calendar-day, stats-panel, timesheet, pull-requests, gh-project, mod-updates…): when in doubt, copy the closest existing pattern instead of inventing one.

## 1. Principles

- **Quiet by default, loud when it matters.** Nothing moves, blinks or shouts when all is well. What needs the person comes first and in colour; the rest is dim.
- **One obvious action.** A card, a dialog or a step has one primary button. Secondary actions are soft or ghost.
- **One spontaneous opening in the whole setup**: the welcome at the first launch after a first install. Everything else opens on a click, or chained right after a click (one window, once). A daily or recurring window is a setting, off unless the person turns it on.
- **Never lose what was shown.** A failed refresh (network, GitHub rate limit) keeps the last data and says so (amber counter, message). Only a real answer changes what is shown or whether a block is visible. No folding, no flashing empty.
- **Live, no restart.** Mods hot-reload, bin scripts run fresh: never ask to restart Herdr. Say "Appliqué, déjà actif" / "Applied, already active".
- **Plain words, in French and English.** Short, concrete, no jargon, for anyone who uses the shared setup (see 9).

## 2. Colour

Theme tokens only: `const t = theme()`. Never hard-code a hex colour in a mod; the palette lives in `settings.json` (`colors`) and the glass in `mods/islands-workspace-chrome/settings.json`.

| Token | Use |
|---|---|
| `t.foreground` | Main text, titles, values |
| `t.muted` | Secondary text, descriptions |
| `t.dim` | Meta, hints, labels, inactive icons, timestamps |
| `t.accent` | Primary action, selection, focus, links, "to do" |
| `t.ansi2` | Success, up to date, done |
| `t.ansi3` / `t.working` | Warning, in progress, stale data, rate limit |
| `t.ansi1` | Error, failed, destructive |
| `t.border` | Island and dialog borders |
| `t.popover` | Dialog / popup background |
| `t.hover` | Row hover |

Tints are the token plus a hex alpha suffix (the codebase scale):

| Alpha | Use |
|---|---|
| `0d` (5 %) | Card / input fill on the dialog background |
| `14` (8 %) | Tinted message background (error, warning) |
| `1f`–`26` (12–15 %) | Selected row, soft button |
| `33` (20 %) | Soft accent button, chip |
| `24` | Input / card border on `foreground` |
| `40`–`55` | Tinted border (error card, highlighted card) |

Island fills go through the `islandFill(t.chrome | t.surface)` helper (respects the islands opacity). Don't stack two tints.

## 3. Type

UI font: the app's UI sans (default). Monospace: `font_family("JetBrainsMono Nerd Font")` for code, diffs, versions, paths, branch/repo names, counters, ports, times in tables.

| Size | Weight | Use |
|---|---|---|
| 18 | bold | Dialog title |
| 13–14 | bold / semibold | Island title, card title, section title |
| 12–12.5 | regular / semibold | Body, rows, buttons |
| 11–11.5 | regular | Secondary lines, descriptions, empty-state hints |
| 10.5 | mono | Meta: repo, "il y a 2 min", versions in headers |
| 11 | semibold, UPPERCASE, `t.dim` | Section label in a dialog |

Line height for wrapped text: `line_height("16px")` at 11.5–12. Truncate single-line titles (`.truncate()` + `min_w(0)`) and put the full text in a `.tooltip()`.

## 4. Space, size, shape

- Spacing steps: 2, 4, 6, 8, 10, 12, 16, 20. Gaps inside a row 6–8; between cards 8–12; between dialog sections 16–18. Island padding 10; dialog padding 20; card padding 10–12.
- Heights: row 30 (40 with a second line), button 26 small / 30 normal, input 30, island header 20, dialog header ~52–68.
- Radii: island 13–14, card / dialog block 10, row / button / input 7–8, chip / icon button 5–6, tiny marks 2–4. `rounded_full()` for pills and counters.

## 5. Icons

- **Lucide only**, as SVG files in the mod folder (`svg("mods/<mod>/<name>.svg")`), fetched from the official repo: `gh api repos/lucide-icons/lucide/contents/icons/<name>.svg -q .content | base64 -d` (strip comments). Sizes 12 (inline), 13–14 (titles, buttons), 16+ (dialog header tiles). Colour with `.text_color(token)`.
- **App icons are content**: a browser's own icon (Volchan's Herd › Rules by folder) is drawn from its PNG with `image()` (from the app's `data/browser-icons/`, made by `bin/herdr-open-url --detect`), the one exception to Lucide only; without one, a letter tile.
- **State marks** use the shared ring set `state-icons/<state>.svg`: working, waiting, done, idle, queued, refresh, refreshing, success, failed, warning, info, paused, stopped, offline, none. "refreshing" is the working drawing. One mark is not a ring: "review" (Lucide clipboard-check, `t.accent`), a Plannotator review waiting for the person. Helper:
  `const stateIcon = (t, state, size = 12) => svg(\`state-icons/${state}.svg\`).size(size).flex_none().text_color(t[STATE_TOKEN[state]]);`
- **No emoji. No `.spin()`, no `.loop()`**: a static state icon shows activity (spinners redraw the window at ~30 fps).

## 6. Components

**Island block** (sidebar / side column panel)
- Root: `rounded(13)`, `bg(islandFill(t.chrome))`, `border_1().border_color(t.border)`, padding 10, gap 4, `overflow_hidden`.
- Header, 20 high: title 13 bold · meta (repo, folder) mono 10.5 `t.dim`, truncating · "il y a X" counter mono 10.5 (amber when stale) · icon buttons (refresh, open) at 12, `t.dim`. The header is the drag handle (`cursor_grab` + `dragPress`).
- Empty / not applicable: one quiet line, icon + text 11.5 `t.dim` (e.g. "Pas de dépôt git").
- Failure: keep the data; the counter turns amber with a tooltip; a tinted card only when there is no data to show.

**Dialog** (`lib/dialog.js`: `openDialog`, `closeDialog`, `markDialog` / `unmarkDialog`, `dialogKit`)
- A native Herdr dialog: `openOverlay({ mod, kind: "dialog", width, height?, props })`, centred over the dimmed app. Without a height it takes its content's (at most `maxDialogH()`: 720, and the app's height less 40). It is not draggable; Esc, a click beside it and its own buttons close it (the view's `close(cx)` runs then).
- One at a time: `openDialog` from one of the mod's dialogs opens the next one, then closes the first (the app stays dimmed). Openers in other mods call `openOverlay` the same way (e.g. Volchan's Herd: `{ mod: "volchan-herd", kind: "dialog", width, height, props: { page, width } }`, 960 x 720 clamped to `shared("app.viewport")` less 40).
- The open dialog marks itself in `init` with `markDialog()` and clears it in `close` with `unmarkDialog()`: `shared("ui.modal")` = `{ mod, modal }` (the overlay id), read with `dialogOpen()` by what waits until no dialog is open.
- `t.popover` background, padding 20. Header (`head`): optional icon tile, title 18 bold, one-line state summary under it (coloured by state), close "x" button top right.
- Opened from Volchan's Herd (a mod's Settings in Mods, `props.from === "volchan-herd"`): the header gets `back: { label: t("dialog.backHerd"), go: () => openHerd("mods") }`, a ghost "Volchan's Herd" link before the "x" that reopens Mods (`openHerd(page)` in `lib/dialog.js`, this dialog making way).
- Body in a scroll area (`overflow_y_scrollbar()`, content wrapped in `v_flex().flex_none()`), sections with UPPERCASE 11 labels.
- Footer (`footer`, 55 high): "Échap pour fermer" hint left (key in a small bordered box), actions right, primary last.
- List + detail (two panes) when items have long details (diffs, notes): list left with selection (`t.accent + "1f"`), detail right, arrow keys move the selection.

**Buttons**
- Primary: `bg(t.accent)`, `text_color(t.accent_foreground ?? t.background)`, 12–12.5 semibold, `rounded(8)`, h 30.
- Soft: `bg(t.accent + "33")`, `t.foreground`, used for card actions.
- Ghost / icon: no fill, `t.dim` → `t.foreground` on hover, `hover(s => s.bg(t.hover))`.
- Destructive: `t.ansi1` text or tint, only with a confirmation step.
- Disabled: `opacity(0.45)` + `cursor_default()` + a tooltip that says why.

**Card**: `bg(t.foreground + "0d")`, `border_1().border_color(t.foreground + "24")`, `rounded(10)`, padding 10–12; highlighted (needs action) with `border_color(t.accent + "55")`.

**Message card** (error / warning): `bg(color + "14")`, `border_color(color + "40")`, `rounded(8)`, icon 13–14 + title 11.5 semibold in `color` + text 11.5 `t.muted`. Red for errors, amber for "recovers by itself" (rate limit, offline).

**Inputs**: h 30, `bg(t.foreground + "0d")`, `border_color(t.foreground + "24")`, `rounded(7)`, text 12.5. `InputState` is created in `init`, never in render. Secrets are shown masked.

**Toggles**: the base `Switch`, row h 30 (40 with a description), label 12.5, description 11.5 `t.muted`.

**Chips / counters**: `rounded_full()`, px 7, 11, `bg(t.foreground + "0d")` or a token tint, `t.muted`.

**Hover cards / tooltips**: `.tooltip()` for truncated text and icon buttons; `HoverCard` / `Popup` for richer previews, built only while hovered.

## 7. States

| State | Show |
|---|---|
| Loading (first time) | skeleton or "Chargement…" 11.5 `t.dim`, `refreshing` icon in the header |
| Refreshing | header icon `refreshing`; keep the content |
| Up to date / done | `success` icon `t.ansi2`, short calm line |
| Needs action | `t.accent` (highlighted border or icon), first in the list |
| Warning / stale / limited | `t.ansi3`, keep data, say when it retries |
| Error | `t.ansi1` message card with what failed and what to do |
| Empty / not applicable | one quiet dim line |

## 8. Motion

Only `.transition` on value changes (widths, colours) and short slides of a block's size. No looping animation. Redraw only when something visible changes (timers check before `cx.notify()`).

## 9. Words (every UI text in French and English)

- **Both languages, always.** Every text a setup mod shows lives in the mod's `i18n/fr.json` and `i18n/en.json` (same keys, flat and dotted: `header.title`; plurals `key.one` / `key.other` with `{n}`; placeholders `{name}`), shown with `t("key", { n, name })` from the mod's `i18n.js` (the same file in every mod but its mod name). No UI text as a literal in the code, tooltips and notifications included. The language is `setup.json`'s `"lang"`, else the system's; the installer's messages are in `setup/i18n/` of the setup repository.
- **Nobody is called "tu".** The setup is shared: French uses neutral, impersonal or infinitive forms ("Réessayer dans un moment", "Choisir une image", "Rien ne s'installe sans accord"), English avoids "you" / "your". What the setup changed is "modifications du setup" / "the setup's changes", never "tes modifications".
- **The name is "Volchan's Herd"**, in both languages, never translated and never doubled with another label. "Setup Herdr" is gone; "le setup" / "the setup" stays a common noun.
- Sentence case, no final period on labels and buttons. Buttons are verbs: "Mettre à jour" / "Update", "Relire le code" / "Review the code", "Installer" / "Install", "Réessayer" / "Retry".
- Say what happened and what to do: "GitHub limite les requêtes : nouvel essai dans 2 min" / "GitHub is limiting requests: next try in 2 min", not "Error 403".
- Times relative in meta ("il y a 3 min" / "3 min ago"), absolute in tooltips ("Mis à jour à 14:32" / "Updated at 14:32").
- In French, no English UI word when a French one exists; product names (Docker, GitHub, Claude Code) stay as they are. No technical IDs in titles (put them in tooltips), no real people's names or personal data in demos.
- **One word per thing (French).** The machine: "ce Mac" / "ce PC" / "cette machine" (Linux), never "ce poste" or "cet ordinateur" (`machineWord()` in volchan-herd gives the key suffix `.mac` / `.pc` / `.linux`). A part of a window: "section", not "volet". A Herdr space: "espace", not "space". The optional mods' list: "Mods", not "catalogue". The machine the setup is published from: "machine éditrice" ("publishing machine"), not "Mac source". Browser and Claude account per folder: "Règles par dossier" ("Rules by folder"), a "règle" ("rule"), not "exception". Reading something again: "Actualiser".

## 10. Technical rules that shape the UI

- Herdr silently stops a mod's synchronous JS after ~0.5 s: long work yields with `await cx.sleep(0)` (not `await null`).
- A hidden block's mod doesn't run: a block that hides itself needs another visible mod to show it again.
- Direct children of a scroll area shrink: wrap them in `v_flex().flex_none()`.
- Windows: no macOS-only tools; see `CLAUDE.md`.

## 11. Process

1. Redesign or new UI: load the `frontend-design:frontend-design` skill, then **propose 2–4 options in an artifact** (each key state shown, pros/cons, a recommendation). No code until the person picks.
2. Implement the chosen option following this file.
3. `herdr-app check mods/<mod>`, then screenshot every state (`herdr-app shot`, demo path removed afterwards) and compare with the mockup.
4. Commit; publish only when asked.
