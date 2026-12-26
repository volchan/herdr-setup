# Installer Volchan's Herd (procédure pour un agent)

But : installer Volchan's Herd, le setup Herdr de ce dépôt, sur la machine de la personne. Tout se lance sans question interactive ;
quand il faut la personne (mot de passe, fenêtre système), le script s'arrête avec le code 2 et une dernière ligne
`ACTION: …` : lui transmettre exactement cette action, attendre qu'elle l'ait faite, puis relancer la même commande.

`<install>` = `./install.sh` (macOS, Linux) ou `powershell -ExecutionPolicy Bypass -File .\install.ps1` (Windows).

Langue : français ou anglais (messages de l'installeur et mods du setup). Toujours passer `--lang fr` ou `--lang en`,
la langue dans laquelle la personne écrit : sans l'option, une installation lancée depuis un terminal interactif pose la
question « Langue / Language » et attend une réponse.

## 1. Le dépôt

S'il n'est pas déjà cloné : `git clone https://github.com/volchan/volchan-herd.git ~/herdr-setup`. Le dépôt est public : aucun compte
GitHub n'est nécessaire.
Travailler ensuite depuis la racine du clone, et le garder : les mises à jour passent par lui.

## 2. État de départ

`<install> --doctor` (JSON) : outils présents (`git`, `herdr-app`, `hc`, `gh`, `az`, `devpod`, `ssh`, `claude`),
police, version déjà installée (`installed_version`), et pour chaque mod optionnel `supported` et `missing`.
S'il manque Python (3.9 ou plus récent), la commande s'arrête sur une `ACTION:` (voir plus haut). `ok` faux : `problems`
dit pourquoi (Python ou Herdr trop ancien, Herdr devant être au moins en version `min_herdr`) ; `hc` doit être présent.

## 3. Installer la base

`<install>` : installe la base du setup (layout islands, réglages, thème, mods toujours installés), sans mod optionnel.
Le script installe ce qui manque (Git, Python, Herdr et herdr-core via les scripts officiels de herdr.dev),
sauvegarde le dossier Herdr existant, copie le setup, installe la police JetBrainsMono Nerd Font.
La config d'avant la première installation va dans `~/.config/herdr-app.backup-before-volchan-herd` et n'est jamais supprimée
(`.backup-avant-setup` pour les installations plus anciennes) ;
les suivantes dans `~/.config/herdr-app.backup-<date>` (les 5 dernières gardées). Indiquer à la personne où est la première.

Les mods externes (projets d'autres auteurs) ne sont pas dans ce dépôt : l'installeur les télécharge depuis leur dépôt
GitHub d'origine, au commit indiqué dans `home/upstream.json`, puis applique les modifications du setup
(`setup/patches/`). Il faut donc le réseau ; hors ligne, il s'arrête sans rien modifier.

- Code 0 : continue.
- Code 2 : transmettre la ligne `ACTION:`, puis relancer.
- Code 1 : lire l'erreur, la corriger si c'est à la portée de l'agent (réseau, droits sur un dossier), sinon la rapporter telle quelle.

## 4. Les mods optionnels

Ils se choisissent dans Herdr, qui les propose après l'installation. Ne pas les installer d'office.
Si la personne en demande explicitement : `<install> --list` pour les ids, `--doctor` pour ce qui manque à chacun
(ex. pull-requests sans `gh` ni `az`), puis `python3 setup/configure.py --add <ids séparés par des virgules>`
(sur Windows : `python`). `<install> --mods <ids>` ou `--all` à la première installation fonctionnent aussi (`--all` laisse de côté timesheet et
les mods dont un prérequis manque sur la machine). `python3 setup/configure.py --remove <ids>` en retire, réglages gardés.

## 5. Vérifier

1. `<install> --doctor` : `ok` vrai, `installed_version` = `repo_version`, les mods ajoutés `installed`.
2. Pour chaque mod installé : `herdr-app check ~/.config/herdr-app/mods/<id>` → `check passed`
   (sur Linux sans bureau, `herdr-app` ne démarre pas : sauter cette étape et le signaler).
3. Si Herdr est ouvert : `herdr-app do layout.switch '{"name":"islands"}'`, puis `herdr-app status` → `"layout": "islands"`, `"errors": []`.
   Sinon, demander à la personne d'ouvrir Herdr (le layout islands est déjà installé).

## 6. Ce qui reste à la personne, selon les mods ajoutés

- pull-requests : `gh auth login` (GitHub) ou `az login` (Azure DevOps).
- timesheet : suivre `home/mods/timesheet/INSTALL.md` (connecteur Atimeus dans Claude).
- calendar-day : autoriser l'accès au Calendrier quand macOS le demande.
- session-bar : l'installeur ajoute le plugin Claude Code `session-bar@herdr-setup` ; relancer les sessions Claude Code ouvertes.
  S'il a signalé un échec : `claude plugin marketplace add <clone>/claude-plugins` (sur Windows avec des `/` : `C:/Users/<nom>/herdr-setup/claude-plugins`)
  puis `claude plugin install session-bar@herdr-setup`. Windows : si `session-bar@herdr-mods` est installé, le désinstaller
  (il écrit dans `C:\c\Users\…`, voir README).
- `~/.local/bin` dans le PATH si l'installeur l'a signalé (macOS, Linux), nouveau terminal sur Windows.

## Mises à jour

Elles arrivent seules : Herdr vérifie le dépôt toutes les 10 minutes et propose la mise à jour dans Mises à jour
(ligne « Volchan's Herd »),
sans redémarrage. À la main : `python3 setup/configure.py --update` (garde les mods installés et les réponses données ;
les mods externes sont retéléchargés à leur nouveau commit d'origine si besoin ; le mod `temps` d'une ancienne installation
devient `timesheet`, avec ses réglages et sa place dans le layout).
Ne pas modifier le clone à la main.

## In English (short)

Same procedure, for an agent installing Volchan's Herd: run `<install> --lang en` (or `--lang fr`, the language the
person uses: without it an interactive terminal asks “Langue / Language”). Exit code 2 ends with an `ACTION:` line for
the person: once it is done, run the same command again; code 1 is a failure to report. `<install> --doctor` shows what is there,
`--list` the optional mods, `python3 setup/configure.py --add <ids>` installs the ones the person asks for (`--remove <ids>`
takes some out, settings kept; they are
otherwise offered in Herdr; `--all` leaves out timesheet and the mods whose requirements are missing). It needs
Python 3.9 or later and Herdr `min_herdr` (`setup/mods.json`) or later: `--doctor` lists what blocks in `problems`. Check with `--doctor` and `herdr-app check ~/.config/herdr-app/mods/<id>`. The first backup
is `~/.config/herdr-app.backup-before-volchan-herd`; tell the person where it is.
