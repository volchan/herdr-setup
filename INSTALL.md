# Installer ce setup (procédure pour un agent)

Tu installes le setup Herdr de ce dépôt sur la machine de la personne. Tout se lance sans question interactive ;
quand il faut la personne (mot de passe, fenêtre système), le script s'arrête avec le code 2 et une dernière ligne
`ACTION: …` : dis-lui exactement cette action, attends qu'elle l'ait faite, puis relance la même commande.

`<install>` = `./install.sh` (macOS, Linux) ou `powershell -ExecutionPolicy Bypass -File .\install.ps1` (Windows).

## 1. Le dépôt

S'il n'est pas déjà cloné : il est privé, il faut un accès GitHub.
- `gh repo clone <propriétaire>/herdr-setup ~/herdr-setup` si `gh auth status` est connecté,
- sinon `git clone <url> ~/herdr-setup` (la personne te donne l'URL ; sur Windows, Git Credential Manager ouvre le navigateur).
Travaille ensuite depuis la racine du clone, et garde-le : les mises à jour passent par lui.

## 2. État de départ

`<install> --doctor` (JSON) : outils présents (`git`, `herdr-app`, `hc`, `gh`, `az`, `devpod`, `ssh`, `claude`),
police, version déjà installée (`installed_version`), et pour chaque mod optionnel `supported` et `missing`.
S'il manque Python, la commande s'arrête sur une `ACTION:` (voir plus haut).

## 3. Choisir les mods

Montre à la personne la liste (`<install> --list`) avec ce que `--doctor` dit manquer pour chacun
(ex. pull-requests sans `gh` ni `az`). Demande lesquels garder. Sans réponse, propose ceux dont rien ne manque.

## 4. Installer

`<install> --mods <ids séparés par des virgules>` (ou `--all`).
Le script installe ce qui manque (Git, Python, Herdr et herdr-core via les scripts officiels de herdr.dev),
sauvegarde le dossier Herdr existant dans `~/.config/herdr-app.backup-<date>`, copie le setup, retire du layout
les panneaux des mods écartés, installe la police JetBrainsMono Nerd Font.

- Code 0 : continue.
- Code 2 : transmets la ligne `ACTION:`, puis relance.
- Code 1 : lis l'erreur, corrige si c'est de ton ressort (réseau, droits sur un dossier), sinon rapporte-la telle quelle.

## 5. Vérifier

1. `<install> --doctor` : `ok` vrai, `installed_version` = `repo_version`, les mods choisis `installed`.
2. Pour chaque mod installé : `herdr-app check ~/.config/herdr-app/mods/<id>` → `check passed`
   (sur Linux sans bureau, `herdr-app` ne démarre pas : saute cette étape et dis-le).
3. Si Herdr est ouvert : `herdr-app do layout.switch '{"name":"islands"}'`, puis `herdr-app status` → `"layout": "islands"`, `"errors": []`.
   Sinon, dis à la personne d'ouvrir Herdr (le layout islands est déjà installé).

## 6. Ce qui reste à la personne, selon les mods choisis

- pull-requests : `gh auth login` (GitHub) ou `az login` (Azure DevOps).
- temps : suivre `home/mods/temps/INSTALL.md` (connecteur Atimeus dans Claude).
- calendar-day : autoriser l'accès au Calendrier quand macOS le demande.
- session-bar : l'installeur ajoute le plugin Claude Code `session-bar@herdr-setup` ; relancer les sessions Claude Code ouvertes.
  S'il a signalé un échec : `claude plugin marketplace add <clone>/claude-plugins` (sur Windows avec des `/` : `C:/Users/<nom>/herdr-setup/claude-plugins`)
  puis `claude plugin install session-bar@herdr-setup`. Windows : si `session-bar@herdr-mods` est installé, le désinstaller
  (il écrit dans `C:\c\Users\…`, voir README).
- `~/.local/bin` dans le PATH si l'installeur l'a signalé (macOS, Linux), nouveau terminal sur Windows.

## Mises à jour

Elles arrivent seules : Herdr vérifie le dépôt toutes les heures et propose la mise à jour dans Mod updates.
À la main : `<install> --update` (garde les mods écartés, ajoute les nouveaux).
Ne modifie pas le clone à la main.
