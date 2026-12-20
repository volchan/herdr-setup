# Changelog

## 2026.12.20.10
- Installation : choix de la langue avec les flèches ↑ ↓ puis Entrée (Windows, macOS, Linux)
- README : commande d'installation Windows en une ligne, qui passe aussi quand les scripts PowerShell sont bloqués

## 2026.12.20.9
- Volchan's Herd : nouveau nom du setup, fenêtre de configuration (agents, mods optionnels, réglages) ouverte depuis la barre latérale ou Mises à jour
- Installation : la base seule, la suite dans Herdr ; sauvegarde de la config d'avant gardée pour de bon ; langue français ou anglais
- Agents : le setup détecte les agents de code installés, choix des agents utilisés et du principal ; « Résoudre avec » propose l'agent choisi
- Mods externes : téléchargés depuis leur origine, avec les modifications du setup appliquées par-dessus
- Mises à jour : les fichiers du setup modifiés ici sont gardés et fusionnés ; en cas de conflit, rien n'est modifié et un agent fusionne
- Saisie des temps : le mod temps devient timesheet, données et réglages gardés
- Textes en français et en anglais dans tous les mods du setup

## 2026.12.20.8
- Fichiers : après une mise à jour du setup, l'onglet Fichiers est de nouveau celui ouvert par défaut (plus Git)

## 2026.12.20.7
- Pages de Claude Code : seule une publication ouvre une page, plus la simple lecture d'un artefact

## 2026.12.20.6
- Mises à jour : « modifications du setup » au lieu de « modifications à toi »

## 2026.12.20.5
- Mises à jour : plus de pastille « en premier » sur le setup

## 2026.12.20.4
- Mises à jour : la liste s'affiche en une fois, sans clignotement
- Setup : vérifié toutes les 10 minutes au lieu d'une fois par heure
- Mac : affiche sa version publiée comme les autres machines

## 2026.12.20.3
- Mises à jour : liste instantanée, vérifications en parallèle (moins d'une seconde), une erreur ne vide plus la liste
- Mises à jour : catalogue des mods du setup, avec Installer, Plus tard et Jamais

## 2026.12.20.2
- Artefacts ouverts une seule fois, à leur première publication, plus à chaque révision

## 2026.12.20.1
- Pages de Claude Code (artefacts, plannotator) ouvertes sur la machine qui affiche Herdr, quelle que soit la machine distante
- Statistiques : LibreHardwareMonitor installé par winget pour toute la machine est bien reconnu

## 2026.12.19.11
- Mises à jour : les mods à jour s'ouvrent aussi (origine, version copiée, tes modifications)

## 2026.12.19.10
- Mises à jour : nouvelle fenêtre en deux volets, liste à gauche, détail et code à droite
- Mises à jour : plus jamais besoin de redémarrer Herdr après une mise à jour
- Design système du setup (DESIGN.md) suivi par tous les mods

## 2026.12.19.9
- Pull requests : suit le dépôt du terminal actif, même dans un seul space
- Pull requests : plus d'ancienne liste affichée sous « Pas de dépôt git »

## 2026.12.19.8
- Projet : le bloc ne se referme plus quand GitHub limite les requêtes ou qu'une mise à jour échoue ; il garde ses dernières données ou affiche l'erreur

## 2026.12.19.7
- Projet : le bloc réapparaît après un redémarrage ou une mise à jour qui l'avait laissé masqué

## 2026.12.19.6
- Projet : quand gh n'est plus connecté, le bloc affiche « GitHub déconnecté » avec un bouton « Se reconnecter »

## 2026.12.19.5
- Calendrier : les très gros agendas Google (plusieurs Mo) se lisent aussi ; au-delà de 8 Mo, un message le dit

## 2026.12.19.4
- Calendrier : les gros agendas iCal (Google) ne restent plus bloqués sur « Lecture de l'agenda »

## 2026.12.19.3
- Calendrier sur tous les OS : fenêtre de setup avec plusieurs sources (Calendrier macOS, Google Agenda, adresses iCal, Outlook classique), choix des agendas, alertes et son
- Layout : les blocs calendrier et stats des mods non installés sont bien retirés

## 2026.12.19.2
- Versions signées : les installations vérifient la signature avant de se mettre à jour
- auto-title : empreintes du binaire figées dans le mod

## 2026.12.19.1
- Stats plus rapides (fréquence 1-5 s), icônes d'état fixes à la place des spinners, corrections de sécurité et moins de polling

## 2026.12.18.9
- Glisser-déposer : pas de surbrillance ni de carte au survol (calendrier, stats, agents) pendant un déplacement.
- Calendrier : la carte de la journée prend toute la largeur de l'île, avec une petite marge.
- Disposition : Pull requests en tête de la colonne de droite.

## 2026.12.18.8
- Notifications : les toasts Herdr reprennent le style des alertes calendrier (tuile d'icône teintée, titre sur le texte, bouton Ouvrir, barre du temps restant en bas).
- Notifications : plus de double bordure ; toasts et alertes calendrier au même rayon de 8 px, que suit la barre.

## 2026.12.18.7
- Calendrier : une île à droite de la barre du haut, de la largeur de la colonne de droite ; rendez-vous en cours ou suivant, temps restant, frise de la journée, la journée complète au survol. La date quitte la barre du haut ; le bloc Aujourd'hui quitte la colonne.
- Calendrier : popup « Ta journée » à la première utilisation du jour, et alertes de rendez-vous (10 min, 1 min, début, débordement) en bas à droite avec leurs propres sons macOS.
- Calendrier : le prochain rendez-vous d'un jour ouvré quand la journée est finie ou vide.
- Mises à jour : la fusion de disposition retire les conteneurs que le setup a supprimés.

## 2026.12.18.6
- Agents dans la barre d'état : puces des agents qui demandent, ont fini ou tournent ; la liste complète au survol, au-dessus de la barre. Le bloc Agents quitte la disposition.
- Stats machine (CPU, RAM, disque) en mini-jauges dans une île à gauche de la barre du haut, de la largeur de la colonne de gauche ; le bloc Cette machine quitte la disposition.
- L'île Fichiers / Changes / Git se déplace en la tirant par ses boutons ; curseur main sur les onglets.
- Rail : l'icône Docker revient après un changement de disposition.
- Mises à jour : la fusion de disposition suit les blocs que le setup déplace dans une nouvelle colonne et retire ceux qu'il a supprimés.

## 2026.12.18.5
- Les mises à jour gardent la disposition de chaque machine (blocs déplacés, tailles) : seuls les réglages du setup, ses nouveaux blocs et les blocs de mods retirés changent

## 2026.12.18.4
- Glisser-déposer des blocs des colonnes latérales par leur en-tête, d'une colonne à l'autre : un squelette montre où le bloc atterrit, un fantôme suit la souris

## 2026.12.18.3
- Projet : un pré-check de 0,5 s affiche le bloc dès qu'un dépôt pas encore vu a un projet, avant le chargement complet

## 2026.12.18.2
- Ports : ouvre sur le Mac les liens envoyés par une machine distante (artefacts Claude Code)

## 2026.12.18.1
- Pull requests: one light GitHub query (3 points instead of ~300 a refresh); the panel no longer runs out of GitHub's API quota and stays empty
- Pull requests: errors in a card above the last list (amber for GitHub's rate limit, red otherwise); a check run twice is listed once (an old failed run no longer turns the CI red)
- Pull requests, Projet: the refresh counter counts seconds, keeps the last success (amber after a failure), fixed width in a mono font
- Projet: shows at once with "Chargement…" for a repo known to have a project, instead of popping in once GitHub answers
- Projet, Temps, Stats, Ports, Docker footer: blocks slide (220 ms) when they appear, disappear or change size

## 2026.12.17.1
- Nouveau mod Projet GitHub ; une mise à jour propose les nouveaux mods (Installer, Plus tard, Jamais) et tout mod du setup s'installe après coup ; correctifs Windows (stats, Neovim, ports)

## 2026.12.12.4
- Files (filetree): deleting works on Windows (Recycle Bin) and Linux (desktop trash, gio); it moved to macOS's ~/.Trash
- Git (git-graph): repositories are found on Windows (Windows' find.exe ran instead of find)
- File viewer: old copies are cleaned on Windows too
- File icons: folders with a space or ' in their name list on Windows
- Port forward: works on Windows with Git's ssh (Windows' OpenSSH has no control master)
- Background, DevPod: Windows file and folder pickers
- Temps: runs with python when python3 is the Microsoft Store shortcut

## 2026.12.12.3
- Windows, Linux: the window buttons are traffic lights at the top of the rail, as on macOS (close, minimize, maximize; glyphs on hover); the rail is 78 px there too, lights centred on the tab bar
- Top bar: the commands box no longer overflows on Windows; the shortcut reads "Ctrl ⇧ P"
- Rail: back on it while it folds, it opens again
- Install from PowerShell 7: Herdr switches to the islands layout (it failed on the JSON quotes)
- Update notes keep their accents on Windows

## 2026.12.12.2
- Session bar: the installer adds its Claude Code plugin (session-bar@herdr-setup, a copy with the Windows fix of cybertron288/herdr-mods PR #4); on Windows the original wrote the meters to C:\c\Users\… and the bar stayed empty
- Setup update: left-out mods are no longer copied then deleted (a running Herdr loaded them and Windows failed with "directory not empty")
- Setup update: a mod left out while Herdr is open is deleted with retries; errors in Mod updates keep their accents; two runs in the same second no longer share a backup folder
- README: Windows note for the session bar (old plugin to uninstall, C:\c to delete, paths with /)

## 2026.12.12.1
- Windows installer: installing Git or Python no longer ends in a call-depth overflow (the winget helper called itself)
- Windows installer: no open Herdr window no longer fails the install on Windows PowerShell 5.1
- Windows installer: accented messages no longer garbled on Windows PowerShell 5.1 (script saved as UTF-8 with BOM)

## 2026.12.11.14
- Pull requests: a running CI turns (spinner), a queued one is a still ring
- Pull requests: compact rows (one 26 px line per PR: CI dot, number, title, then conflict, comments, auto-merge, vote and author initial as icons); flat section headers; the hover card keeps the detail

## 2026.12.11.13
- Dead code: space.colors writer, sidebar.collapsed flag, stale see-through comments, unused layout imports and 3 unused icons removed; spaces git dirs without the old shim; one Python launcher in Mod updates (the status check now gets brew's PATH too)
- Docker: volume export mounts only ~/docker-exports, never overwrites (dated name) and gives the archive back to the user; sudo rule refused unless docker's real binary and its folder are root-owned and not writable by others
- DevPod ssh guard keeps a symlinked ~/.ssh/config and creates its temp file with the final permissions; mod updates skip upstream paths that would leave the mod folder
- Tabs swipe ignores sub-pixel and horizontal scrolls; Files search rescans after new files during a scan; Changes commit confirmation doesn't carry over to another space; Pull requests keeps its key while a slow first load runs
- Top bar: one setup check at a time, a failed one retried in 5 minutes instead of every minute; unused image import, sidebar icon and recheck=true case removed
- Temps: a tool Claude wasn't asked to use is journaled and reported instead of cutting the save short; a failed task-list refresh is retried in an hour; tasks.json never committed nor published
- Pull requests: approve/reject refused when the PR got new commits since shown; merge modes read fresh when merging; own PRs fetched by author past 100 open PRs; who-am-I cached 10 min; a failed Azure rights check isn't cached; Azure URLs encode project names
- Setup publish: a failed commit really restores VERSION/CHANGELOG/source; a run finishes a previous one's push, tag and release even without an upstream; release notes go through the personal-data scan
- Files: "Envoyer à l'agent" from the menu puts the clipboard back (the panel sends it); Claude activity watch retries instead of stopping on the first error
- Tabs: a trackpad swipe moves one tab instead of several; the + button's room is kept so the last tab no longer overflows; dragging a tab that just closed no longer throws
- Space menu: one git call instead of two to know if the space is a worktree
- Space menu: a click in the 400 ms after the worktree rows appear is ignored instead of hitting the row that moved in
- DevPod: requests queue up, two quick clicks both run
- DevPod ssh guard: ~/.ssh/config rewritten atomically with its permissions kept; a host without --user is left as is instead of crashing
- Temps settings: saves run one after another, quick ± clicks no longer drop a value
- Temps: save check tolerates the quantity format and comment spacing Claude sends (no false "appel(s) non demandé(s)")
- Mod updates: a file deleted on one side and changed on the other leaves a .CONFLICT note that blocks apply until resolved
- Pull requests: only the focused tab's folders pick the repo (no other space's PRs); Azure: seen-review state kept per repo ("Nouvelle review" no longer lost), project and repo names with spaces work
- Mod updates: honours a custom Herdr home, upstream.json written atomically
- Setup publish: gh identity checked before any file changes, version files restored on a failed commit, a failed push is retried on the next publish, gh found from the Mod updates window, a blocked publish shows what it found; Claude conflict tab works without zsh and with a custom home
- Session bar: no git poll every 8 s while the window is hidden
- Calendar: no Calendar read every minute while the window is hidden
- Docker updates: checked once an hour per machine (switching spaces reuses the answer); after an apt/dnf upgrade the check waits 3 minutes instead of seeing the old version
- DevPod: logs past 400 lines no longer jump back to the bottom every second; workspace poll never overlaps and pauses while hidden
- Git graph: no 15 s refresh while the window is hidden
- Files: with a working folder watch, the full reload runs once a minute instead of every 10 s; none while hidden; stale watches cancelled; one search scan at a time; remote search index refreshed
- Temps: devpod cache read every 10 minutes instead of every minute, devpod state asked once a minute, an away machine is retried by refreshing (no more stuck "Connexion…")
- Pull requests: who I am, merge modes and rights cached an hour, one PR list per refresh (GitHub 6 calls → 2, Azure 2 lists → 1), no refresh while the window is hidden
- Spaces: branch check without walking untracked files, one cached rev-parse per place instead of two per check
- Spaces: look for new spaces and finished commands every second instead of 4 times a second, and not while the window is hidden
- Spaces: remove unused rowHeight, MARK/fill, glyph and tone
- Islands menu: remove the pane and global item sets (only tabs and spaces open this menu)
- Tabs: remove the unreachable per-space panel memory and an unused import
- Chrome: remove the unreachable no-props bar, toggleSidebar, button(), updatesRow and the source Mac's unused setup check (a Python run every minute)
- Remove 29 unused icons (chrome, docker, devpod)
- Pull requests: remove unused dot/ciDot and the always-failing side detection (the island is always on the right)
- Stats: keep only the machine card the layout shows (-85 lines, no hidden Claude reads every 4 s), no overlapping reads, no stale machine numbers after a space switch
- Remove the dead see-through/wallpaper code from 12 mods (backgrounds.seeThrough is written by nothing); the main pane's faded color now follows a theme change
- Remove dead mods: terminals-bar-edited, islands-workspace-status, sysstats, claude-quotas (in no layout, opened by nothing)
- Temps: a space can be linked to several projects
- Temps: a connector error no longer replaces the project list (validated before writing, unusable list retried hourly)
- Windows and Linux: minimize, maximize and close at the right end of the top bar (the islands layout hides the title bar)
- Revert tabs-strip window controls (they belong in the top bar)
- Tabs: window controls drawn at the end of the tabs strip on Windows and Linux (the islands layout never placed the actions card)
- Wallpaper: only delete files this dialog copied (strict name check)
- Temps: claude runs without built-in tools (summaries without any MCP either) and stops on an unrequested tool, startup keeps config.json, Cmd-Enter follows the visible button (delete confirmation)
- Setup export: scan catches tokens and private keys, uppercase and Windows home paths, accented blocklist words, and the -m notes
- Changes: one folder watch at a time (no pile-up per pane switch), refresh requested mid-run reruns, commit asks before adding untracked files
- Pull requests: actions target the repo of the shown list, merges pinned to the shown head commit, unknown actions refused, no stacked reloads, merge confirmation expires
- Ports: no ssh connection leak on a stale socket, target passed without shell interpolation, master closed when a machine leaves
- Docker: safe NOPASSWD rule (root-owned docker only, visudo check, root warning), working volume export, refresh after context/Desktop actions and Back
- Mod updates: details stage in a temp folder (no longer wipes a conflict being resolved), commit only the updated mod

## 2026.12.11.12
- Mod Docker, titres d'îlots unifiés, onglets Changes et Git sans bordure

## 2026.12.11.11
- Mod updates badge counts only updates to install; its icon is neutral at zero

## 2026.12.11.10
- Stop tracking runtime layout state; setup status ignores files the export never publishes

## 2026.12.11.9
- Redesign complet : rail et drawer, barre du haut, colonnes, dialogues, toasts

## 2026.12.11.8
- Installation faisable par un agent : aucune question hors terminal, code 2 et ligne ACTION quand il faut la personne
- Nouveau --doctor : diagnostic JSON des prérequis et de ce qui manque à chaque mod
- INSTALL.md réécrit en procédure pour agent

## 2026.12.11.7
- Setup check: a missing setup.json reads as null, not an error

## 2026.12.11.6
- Setup status in the sidebar refreshes every minute on the source Mac

## 2026.12.11.5
- Mod updates always shows the setup: Publish on the source Mac, Update or the error on installed copies

## 2026.12.11.4
- Setup update lives in the Mod updates dialog, no separate row or dialog

## 2026.12.11.3
- Setup update: clear the sidebar row when no setup is installed

## 2026.12.11.2
- Setup update: full title
- herdr-setup-export: push the version tag

## 2026.12.11.1
- Première version
