# Herdr setup

Un setup complet pour [Herdr](https://herdr.dev) : layout « islands » (fond verre, sidebar, panneaux), thème, réglages,
et une sélection de mods. Fonctionne sur macOS (Apple silicon), Linux (x86_64, arm64) et Windows (x86_64).

## Installer

Le dépôt est privé : il faut y avoir été invité. L’URL est sur la page GitHub du dépôt (bouton « Code »).

**macOS / Linux**

```sh
git clone <url de ce dépôt> ~/herdr-setup
~/herdr-setup/install.sh
```

**Windows** (PowerShell)

```powershell
git clone <url de ce dépôt> $HOME\herdr-setup
& $HOME\herdr-setup\install.ps1
```

Sans git sur Windows : `winget install Git.Git`, puis rouvre PowerShell.

**Windows et la barre de session (quotas Claude)** : le plugin Claude Code d'origine (`session-bar@herdr-mods`) écrit
ses compteurs dans `C:\c\Users\<toi>\…` au lieu de ton dossier, et la barre reste vide (cybertron288/herdr-mods#7).
Le setup installe à la place une copie corrigée, `session-bar@herdr-setup` (correctif de la PR #4 de ce dépôt-là).
Si tu avais installé l'ancien plugin à la main : `claude plugin uninstall session-bar@herdr-mods`, puis supprime
`C:\c` s'il ne contient que `Users\<toi>\.local\state\herdr-session-bar`. Chemins Windows à donner à `claude` :
avec des `/` (`C:/Users/<toi>/herdr-setup/claude-plugins`), les `\` sont refusés ou mangés par le shell.

L'installeur :
1. installe ce qui manque : Herdr et herdr-core (scripts officiels de herdr.dev), git, Python 3 (et sur Windows `sh`/`bash` via Git for Windows) ;
2. demande quels mods optionnels garder (`--all` pour tout, `--mods a,b` pour une liste, `--list` pour les voir) ;
3. sauvegarde ton dossier Herdr actuel (`~/.config/herdr-app.backup-<date>`), puis copie le setup ;
4. installe la police JetBrainsMono Nerd Font et passe Herdr sur le layout « islands ».

Tes fichiers que le setup ne fournit pas (`mods/*/config.json`, état des mods) sont gardés.

**Par un agent** (Claude Code…) : donne-lui ce dépôt et dis « installe ce setup » ; il suit `INSTALL.md`
(aucune question interactive, il te demande seulement ce qu'il ne peut pas faire seul).

## Mods

Toujours installés : l'habillage islands (barres, onglets, sidebar, spaces, agents), Mod updates, Background.

Au choix :

| id | rôle |
|----|------|
| filetree | panneau Files : arbre, git status, recherche |
| git-graph | panneau Git : historique en graphe |
| stats-panel | CPU, RAM, disque |
| session-bar | barre de session Claude Code sous le terminal : modèle, contexte, quotas 5h / 7d (installe le plugin Claude Code `session-bar@herdr-setup`) |
| pull-requests | PR GitHub / Azure DevOps (`gh` ou `az` connecté) |
| devpod-controls | workspaces DevPod |
| port-forward | redirection des ports des machines distantes |
| calendar-day | événements du jour (macOS) |
| temps | feuille de temps Atiméüs (voir `home/mods/temps/INSTALL.md`) |
| auto-title | titres d'onglets automatiques |
| revive | rouvre les sessions d'agents |

## Mises à jour

Chaque installation regarde ce dépôt toutes les heures. Quand une version plus récente existe, Herdr affiche une
notification et « Mod updates (1) » en bas de la sidebar : la ligne « Setup Herdr » de cette fenêtre montre ce qui a changé et propose
**Update** (puis **Restart Herdr**). Les mods que tu avais écartés restent écartés, les nouveaux mods sont ajoutés.

À la main : `python3 setup/configure.py --check` puis `--update` (sur Windows : `python`).

## Versions

`VERSION` suit `AAAA.M.J.N` (date de publication, N-ième du jour). Chaque version a son tag `v…`, une release GitHub
et une entrée dans `CHANGELOG.md`. Pour revenir à une version : `git checkout v<version>` dans le clone, puis
`python3 setup/configure.py --mods <ids>`.
