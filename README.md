# Volchan's Herd

Un setup complet pour [Herdr](https://herdr.dev) : layout « islands » (fond verre, sidebar, panneaux), thème, réglages,
et une sélection de mods. Fonctionne sur macOS (Apple silicon), Linux (x86_64, arm64) et Windows (x86_64).

## Installer

Le dépôt est privé : il faut y avoir été invité. L'URL est sur la page GitHub du dépôt (bouton « Code »).

**macOS / Linux**

```sh
git clone <url de ce dépôt> ~/herdr-setup
~/herdr-setup/install.sh
```

**Windows** (PowerShell)

```powershell
git clone <url de ce dépôt> $HOME\herdr-setup; powershell -ExecutionPolicy Bypass -File $HOME\herdr-setup\install.ps1
```

Sans git sur Windows : `winget install Git.Git`, puis rouvrir PowerShell.

**Langue** : français ou anglais, pour l'installeur et les mods du setup. La première étape de l'installation la demande
(« Langue / Language ») : flèches haut et bas, puis Entrée ; la langue du système est déjà choisie. Sans terminal interactif, ou avec
`--lang fr` / `--lang en`, rien n'est demandé. Le choix est gardé dans `setup.json` (`"lang"`) ; une mise à jour ne le
redemande jamais.

**Windows et la barre de session (quotas Claude)** : le plugin Claude Code d'origine (`session-bar@herdr-mods`) écrit
ses compteurs dans `C:\c\Users\<nom>\…` au lieu du dossier personnel, et la barre reste vide (cybertron288/herdr-mods#7).
Le setup installe à la place une copie corrigée, `session-bar@herdr-setup` (correctif de la PR #4 de ce dépôt-là).
Si l'ancien plugin a été installé à la main : `claude plugin uninstall session-bar@herdr-mods`, puis supprimer
`C:\c` s'il ne contient que `Users\<nom>\.local\state\herdr-session-bar`. Chemins Windows à donner à `claude` :
avec des `/` (`C:/Users/<nom>/herdr-setup/claude-plugins`), les `\` sont refusés ou mangés par le shell.

L'installeur :
1. installe ce qui manque : Herdr et herdr-core (scripts officiels de herdr.dev), git, Python 3 (et sur Windows `sh`/`bash` via Git for Windows) ;
2. sauvegarde le dossier Herdr actuel, puis copie la base du setup (sans mod optionnel) ;
3. installe la police JetBrainsMono Nerd Font et passe Herdr sur le layout « islands ».

Les mods optionnels se choisissent ensuite dans Herdr, qui les propose (ou `python3 setup/configure.py --add a,b` ;
`--list` pour les ids, `--all` ou `--mods a,b` à l'installation restent possibles).

Sauvegardes : la config d'avant la première installation est copiée dans `~/.config/herdr-app.backup-before-volchan-herd`
(`.backup-avant-setup` pour les installations plus anciennes) et n'est jamais supprimée ; chaque installation ou mise à
jour suivante fait une copie `~/.config/herdr-app.backup-<date>` (les 5 dernières sont gardées). Les fichiers que le setup
ne fournit pas (`mods/*/config.json`, état des mods) sont gardés. `AGENTS.local.md` (les notes que lisent les agents) n'est
installé que s'il manque : une installation ou une mise à jour ne le remplace jamais ; `CLAUDE.md` (qui l'importe) non plus,
sauf s'il est une copie livrée par une version précédente du setup. Plusieurs mods installés d'un coup depuis Herdr font
une seule copie.

**Mods externes** : les mods repris d'autres projets (filetree, file-icons, session-bar, git-graph, auto-title, l'habillage
islands et son layout ; liste dans `home/upstream.json`) ne sont pas copiés dans ce dépôt. L'installeur les télécharge
depuis leur dépôt d'origine, au commit noté, puis applique les modifications du setup (`setup/patches/`). Il faut le
réseau pour installer ; hors ligne, l'installeur s'arrête sans rien changer.

**Par un agent** (Claude Code…) : lui donner ce dépôt et dire « installe ce setup » ; il suit `INSTALL.md`
(aucune question interactive, il ne demande que ce qu'il ne peut pas faire seul).

## Mods

Toujours installés (la base) : l'habillage islands (barres, onglets, sidebar, spaces, agents), Mises à jour (mod-updates), Fond d'écran (background-settings).

Optionnels, proposés dans Herdr :

| id | rôle |
|----|------|
| filetree | panneau Files : arbre, git status, recherche |
| git-graph | panneau Git : historique en graphe |
| stats-panel | CPU, RAM, disque |
| session-bar | barre de session Claude Code sous le terminal : modèle, contexte, quotas 5h / 7d (installe le plugin Claude Code `session-bar@herdr-setup`) |
| pull-requests | PR GitHub / Azure DevOps (`gh` ou `az` connecté) |
| gh-project | projet GitHub (Projects) lié au dépôt actif (`gh` avec le droit `read:project`) |
| devpod-controls | workspaces DevPod |
| port-forward | redirection des ports des machines distantes |
| calendar-day | événements du jour (macOS) |
| timesheet | feuille de temps Atiméüs (voir `home/mods/timesheet/INSTALL.md` ; s'appelait `temps`, renommé à la mise à jour avec ses réglages) |
| auto-title | titres d'onglets automatiques |
| revive | rouvre les sessions d'agents |

## Mises à jour

Chaque installation regarde ce dépôt toutes les 10 minutes. Quand une version plus récente existe, Herdr affiche une
notification et « Mises à jour (1) » en bas de la sidebar : la ligne « Volchan's Herd » de cette fenêtre montre ce qui a
changé et propose **Mettre à jour**, appliqué sans redémarrer Herdr. Les mods écartés restent écartés, les nouveaux sont proposés.

À la main : `python3 setup/configure.py --check` puis `--update` (sur Windows : `python`).

## Versions

`VERSION` suit `AAAA.M.J.N` (date de publication, N-ième du jour). Chaque version a son tag `v…`, une release GitHub
et une entrée dans `CHANGELOG.md`. Pour revenir à une version : `git checkout v<version>` dans le clone, puis
`python3 setup/configure.py` (réinstalle les mêmes mods).

## In English

Volchan's Herd is a full setup for [Herdr](https://herdr.dev): the islands layout, theme, settings and a set of mods,
on macOS, Linux and Windows. The installer and every mod of the setup speak French or English.

- Install: `git clone <repository url> ~/herdr-setup`, then `~/herdr-setup/install.sh` (Windows:
  `& $HOME\herdr-setup\install.ps1`). The first step asks “Langue / Language”, with the system language already
  selected (Enter keeps it); `--lang en` (or `fr`) skips the question, and a run without a terminal takes the system
  language. The choice is kept in `setup.json` (`"lang"`) and never asked again on updates.
- The installer installs what is missing (Herdr, herdr-core, git, Python 3), backs up the Herdr folder (the first backup,
  `~/.config/herdr-app.backup-before-volchan-herd`, is kept for good), copies the base and the font. Optional mods are
  offered in Herdr afterwards (`python3 setup/configure.py --add a,b`, `--list` for the ids). `AGENTS.local.md` is
  installed only when missing and never replaced; nor is `CLAUDE.md` (which imports it), unless it is a copy an older
  setup version shipped.
- External mods are downloaded from their origin at the recorded commit and patched (`setup/patches/`): the network is needed.
- Updates: Herdr checks this repository every 10 minutes; the “Volchan's Herd” row of Updates shows what changed and
  applies it without restarting Herdr. By hand: `python3 setup/configure.py --check`, then `--update`.
- An agent installing the setup follows `INSTALL.md`.
