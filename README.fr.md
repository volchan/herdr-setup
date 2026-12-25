# Volchan's Herd

[English](README.md)

[![Licence : MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)
![macOS · Linux · Windows](https://img.shields.io/badge/plateforme-macOS%20%C2%B7%20Linux%20%C2%B7%20Windows-lightgrey.svg)

Un setup complet pour [Herdr](https://herdr.dev), l'application de bureau pour les terminaux et les agents de
code : la disposition **islands** (fond en verre, panneaux latéraux, îlots arrondis), un thème, des réglages et un
ensemble de mods pour git, les pull requests, les agendas, les machines, les conteneurs et plus encore. Il fonctionne
sur macOS (Apple silicon), Linux (x86_64, arm64) et Windows (x86_64), en anglais ou en français.

![Volchan's Herd : tout le setup](docs/images/setup.png)

- [Ce que contient le setup](#ce-que-contient-le-setup)
- [Installation](#installation)
- [Premier lancement, la fenêtre Volchan's Herd](#premier-lancement-la-fenêtre-volchans-herd)
- [Mises à jour](#mises-à-jour)
- [Désinstallation](#désinstallation)
- [Sauvegardes et fichiers personnels](#sauvegardes-et-fichiers-personnels)
- [Mods externes](#mods-externes)
- [Ligne de commande](#ligne-de-commande)
- [Dépannage](#dépannage)
- [Versions](#versions)
- [Contribuer](#contribuer)
- [Sécurité](#sécurité)
- [Licence](#licence)
- [Documentation des mods](docs/README.fr.md)

## Ce que contient le setup

**Toujours installés (la base)**

| Mod | Ce qu'il fait |
|-----|---------------|
| [Volchan's Herd](docs/volchan-herd.fr.md) | L'accueil du setup : agents, connexions, navigateurs par dossier, apparence, Revive, mods optionnels, machines, sauvegarde et désinstallation |
| [Mises à jour](docs/mod-updates.fr.md) | Mises à jour du setup et de chaque mod externe qu'il suit, avec ce qui a changé |
| [Relectures](docs/reviews.fr.md) | Les relectures Plannotator en attente sur chaque machine, dans un bouton du rail, avec une marque violette sur leur space |
| [Fond d'écran](docs/wallpaper.fr.md) | L'image de fond de la fenêtre, son ajustement et l'opacité des îlots |
| [Islands](docs/islands.fr.md) | L'apparence en îlots : barre latérale, rail, onglets, spaces, liste des agents, panes, menus, notifications |
| [Nettoyage des branches](docs/branch-cleanup.fr.md) | Depuis le menu du space : supprimer les branches fusionnées d'un dépôt, celles disparues du dépôt distant et les vieux worktrees, ce qui est sûr coché d'office |

**Optionnels, proposés dans la fenêtre Volchan's Herd**

| Mod | Ce qu'il fait | Prérequis |
|-----|---------------|-----------|
| [Arborescence de fichiers](docs/filetree.fr.md) | Panneau Fichiers : arbre, état git, recherche | |
| [Graphe git](docs/git-graph.fr.md) | Panneau Git : historique en graphe, branches | git |
| [Stats machine](docs/stats-panel.fr.md) | CPU, mémoire et disque dans la barre latérale | |
| [Barre de session Claude Code](docs/session-bar.fr.md) | Modèle, contexte et quotas 5h / 7j sous le terminal | Claude Code |
| [Pull requests](docs/pull-requests.fr.md) | Les pull requests personnelles et celles qui attendent une relecture | `gh` ou `az` |
| [Projet GitHub](docs/gh-project.fr.md) | Le tableau GitHub Project du dépôt actif | `gh` |
| [Contrôles DevPod](docs/devpod-controls.fr.md) | Démarrer, arrêter et reconstruire des workspaces DevPod | `devpod` |
| [Ports redirigés](docs/port-forward.fr.md) | Ports des machines distantes, redirigés vers ce poste | `ssh` |
| [Calendrier du jour](docs/calendar-day.fr.md) | Événements du jour, avec un résumé du matin | une adresse iCal |
| [Saisie des temps Atiméüs](docs/timesheet.fr.md) | Feuille de temps mensuelle pour Atiméüs, remplie avec Claude | Claude Code |
| [Titres automatiques](docs/auto-title.fr.md) | Titres d'onglets écrits d'après la tâche de l'agent | |
| [Revive](docs/revive.fr.md) | Rouvre les sessions d'agents après un redémarrage ; instantanés, dérivations, messages de redémarrage | |

[Conteneurs](docs/containers.fr.md) a sa propre fenêtre (bouton du rail) quand la machine active a `docker` (OrbStack, Docker Desktop ou Docker Engine).

## Installation

### 1. Prérequis

Seulement git. Le dépôt est public : le cloner et le mettre à jour ne demandent aucun compte GitHub. L'installeur
ajoute le reste (Python, Herdr, la police).

### 2. Cloner et lancer l'installeur

`<url du dépôt>` est l'adresse de ce dépôt, donnée par le bouton **Code** de sa page GitHub.

**macOS / Linux**

```sh
git clone <url du dépôt> ~/herdr-setup
~/herdr-setup/install.sh
```

**Windows** (PowerShell)

```powershell
git clone <url du dépôt> $HOME\herdr-setup; powershell -ExecutionPolicy Bypass -File $HOME\herdr-setup\install.ps1
```

Pas de git sur Windows ? Lancer `winget install Git.Git`, puis ouvrir une nouvelle fenêtre PowerShell. Sur un PC
qui fait tourner un serveur SSH, Windows demande une fois une autorisation pendant l'installation, pour ajouter
la garde du core (étape 6 ci-dessous).

Garder le clone là où il est : les mises à jour passent par lui.

### 3. Choisir la langue

La première étape demande **Langue / Language** : choisir avec les flèches, puis valider avec Entrée (la langue du
système est présélectionnée).
Ce choix fixe la langue de l'installeur et de chaque mod du setup, et il est conservé pour les mises à jour.
`--lang en` ou `--lang fr` saute la question.

### 4. Ce que fait l'installeur

1. Il installe ce qui manque : Herdr et herdr-core (scripts officiels de herdr.dev), git et Python 3
   (sur Windows, Git for Windows apporte aussi `sh` et `bash`). Il faut Python 3.9 ou plus récent et Herdr 0.1.21 ou
   plus récent (`min_herdr` dans `setup/mods.json`) ; avec un Herdr plus ancien, il s'arrête et demande de le mettre à jour.
2. Il sauvegarde le dossier Herdr actuel (voir [Sauvegardes](#sauvegardes-et-fichiers-personnels)). La première
   installation remplace `settings.json` et `keys.json` par ceux du setup et le signale ; les précédents restent dans
   cette sauvegarde.
3. Il télécharge les mods externes depuis leurs dépôts d'origine, une ligne par mod
   (`Téléchargement de islands-agents depuis github.com/…`), et leur applique les modifications du setup.
4. Il copie la base du setup, installe la police JetBrainsMono Nerd Font et passe Herdr sur la disposition islands.
5. Il liste les agents de code trouvés (Claude Code, Codex, Copilot, Cursor, Gemini, OpenCode, Pi). Le choix des
   agents avec lesquels le setup travaille se fait dans Herdr.
6. Sur Windows, sur un PC qui fait tourner un serveur SSH (OpenSSH, service `sshd`) : il ajoute la garde du core,
   avec une demande d'autorisation de Windows (UAC). Après un redémarrage, Herdr sur une autre machine peut se
   reconnecter en SSH avant toute ouverture de session et y démarrer le core de Herdr, élevé et hors de la session du
   bureau ; Herdr sur le bureau ne peut alors plus l'atteindre (« cannot access its pipe »). À chaque ouverture de
   session, la tâche planifiée **Herdr core guard** (élevée) arrête un core qui tourne hors de la session du bureau,
   puis, si aucun core ne tourne dans la session du bureau, lance **Herdr core start** (non élevée,
   `bin/herdr-core-guard.ps1 -Start`), qui l'y démarre : les sessions se reprennent dès l'ouverture de session, sans
   ouvrir Herdr d'abord. La tâche élevée ne lance que des
   programmes de Windows avec une commande écrite à l'installation : rien du dossier Herdr, que le compte peut
   modifier, ne tourne élevé. Une ligne dans `%LOCALAPPDATA%\herdr-core\guard.log` chaque fois qu'elle démarre le core. Les
   mises à jour ne demandent rien une fois les tâches en place (celles d'une ancienne version sont remplacées une fois,
   avec une demande d'autorisation). Autorisation refusée : l'installation continue sans la garde (voir
   [Dépannage](#dépannage)).

Il a besoin d'une connexion réseau. Hors ligne, il s'arrête avant de modifier quoi que ce soit.

### Installer avec un agent

Donner ce dépôt à un agent de code (Claude Code, par exemple) et lui demander d'« installer ce setup ». Il suit
[INSTALL.md](INSTALL.md), qui s'exécute sans question interactive et ne demande que ce que l'agent ne peut pas faire
lui-même.

## Premier lancement, la fenêtre Volchan's Herd

Après l'installation, ouvrir la fenêtre **Volchan's Herd** avec l'icône de paquet en bas du rail. L'icône porte une
petite marque tant qu'il reste quelque chose à faire (agents à choisir, réglages, mods optionnels à décider ; les mods
réglés sur **Jamais** ne comptent pas ; agents et mods même avant la première ouverture de la fenêtre). La fenêtre
s'ouvre sur **Aperçu**, qui liste ce qui reste sous **À faire**, puis ce qui est déjà en place ; une barre latérale
mène à chaque volet (Agents, Connexions, Navigateurs, Apparence, Revive, Mods, Machines, Sauvegarde). La fenêtre ne s'ouvre pas
d'elle-même, sauf pour suivre une installation qui tourne encore après un rechargement, ou pour demander les agents
d'une nouvelle machine distante.

![La fenêtre Volchan's Herd](docs/images/volchan-herd-welcome.png)

1. **Agents** : cocher les agents de code avec lesquels le setup doit travailler, et choisir l'agent principal.
2. **Mods** : chaque carte indique ce que fait le mod et ce dont il a besoin. Choisir **Installer**,
   **Plus tard** ou **Jamais** pour chacun ; les mods dont les prérequis manquent démarrent sur Plus tard.
3. Cliquer sur **Installer N mods**. Les agents cochés sont enregistrés avec eux. La liste suit l'installation au fur
   et à mesure : d'abord les mods fournis avec le setup, puis chaque téléchargement, puis la copie. Rien ne redémarre.
4. Une fois tout installé, le pied de fenêtre l'indique. Ouvrir **Aperçu** depuis la barre latérale : il
   montre ce qui reste à régler (connecter GitHub, choisir les agendas…), chaque point avec son bouton.

![Installation des mods](docs/images/volchan-herd-install.png)

La fenêtre reste disponible ensuite : c'est là que se changent les agents, que s'ajoute un mod écarté, que se trouve
la première sauvegarde et que se fait la désinstallation. Voir [docs/volchan-herd.fr.md](docs/volchan-herd.fr.md).

Son volet **Navigateurs** choisit le navigateur qui ouvre les liens de Herdr (pages de Claude Code et de Plannotator,
ports transférés, liens des mods), avec des exceptions par dossier et par machine ; chaque machine qui fait tourner
Herdr garde sa propre liste. Les liens ouverts par Cmd-clic (Ctrl-clic) dans un terminal ne sont pas couverts : ils
s'ouvrent dans le navigateur du système.

## Mises à jour

Chaque copie installée interroge ce dépôt toutes les 10 minutes. Quand une nouvelle version sort, Herdr affiche une
notification et un badge sur le bouton **Mises à jour** du rail. La fenêtre Mises à jour
montre ce qui a changé (dans la langue du setup) et propose **Mettre à jour vers {version}**, qui s'applique sans
redémarrer Herdr. Les mods écartés le restent ; les nouveaux mods sont proposés.

Chaque version est signée : une mise à jour dont le tag ne correspond pas à la clé de signature du setup est refusée, de même
qu'une version qui n'est pas plus récente que celle installée.

La vérification tourne en arrière-plan, sans question.

À la main : `python3 setup/configure.py --check`, puis `--update` (Windows : `python`).

## Désinstallation

Dans la fenêtre Volchan's Herd, volet **Sauvegarde**, cliquer sur **Désinstaller le setup**.
Après confirmation, le setup :

1. remet en place le dossier Herdr d'avant le setup (`~/.config/herdr-app.backup-before-volchan-herd`),
2. garde le dossier actuel à côté, dans `~/.config/herdr-app.removed-<date>` : rien n'est supprimé,
3. retire ce que le setup avait ajouté à Claude Code dans chacun de ses comptes (hooks, environnement, plugin de la
   barre de session, ligne Plannotator du `CLAUDE.md` si elle n'a pas été modifiée) et, sur Windows, les tâches de la garde du core (une demande d'autorisation),
4. redémarre Herdr.

À la main : `python3 setup/configure.py --uninstall --restart`.
Pour revenir au setup, relancer la commande d'installation.

## Sauvegardes et fichiers personnels

- Avant la première installation, le dossier Herdr est copié dans `~/.config/herdr-app.backup-before-volchan-herd`.
  Cette copie est conservée définitivement : c'est elle que la désinstallation remet en place.
- Chaque installation ou mise à jour ultérieure crée `~/.config/herdr-app.backup-<date>` ; les 5 dernières sont
  conservées. Plusieurs mods installés d'un coup ne font qu'une seule copie.
- Les fichiers personnels survivent aux mises à jour : réglages des mods (`mods/*/config.json`), `data/`, état des
  mods, et le fond d'écran (le choix dans la disposition et son image dans `backgrounds/`). Les modifications locales
  faites sur les fichiers du setup sont fusionnées avec la nouvelle version.
- Un fichier que la nouvelle version ne fournit plus est retiré s'il est resté tel que livré (`setup.json` liste les
  fichiers installés) ; un fichier modifié ici reste, et la mise à jour le signale.
- `AGENTS.local.md` (les notes que chaque agent lit) n'est installé que s'il manque et n'est jamais remplacé. Il en
  va de même pour `CLAUDE.md`, sauf si c'est une copie livrée par une ancienne version du setup.

## Plusieurs comptes Claude Code

Claude Code range un compte dans un dossier de config : `~/.claude` par défaut, un autre quand il est lancé avec
`CLAUDE_CONFIG_DIR` (par exemple un compte de travail dans `~/.claude-work`). Le setup trouve les comptes de la machine
de la même façon partout :

- `~/.claude`, le compte par défaut ;
- chaque dossier `~/.claude-*` qui contient un `.claude.json` ;
- chaque dossier qu'un profil shell donne à `CLAUDE_CONFIG_DIR` : `.zshrc`, `.zprofile`, `.zshenv`, `.bashrc`,
  `.bash_profile`, `.profile`, le `config.fish` de fish et le profil PowerShell, y compris un hook qui choisit le compte
  selon le dossier ;
- chaque dossier cité dans le `programs.json` de Herdr (un agent lancé par `env CLAUDE_CONFIG_DIR=… claude`).

Ce que le setup en fait :

- L'installeur ajoute ses réglages Claude Code (pages ouvertes sur la machine qui affiche, un port libre pour chaque
  relecture Plannotator, plugin de la barre de session) à chaque compte, et la désinstallation les retire de chaque
  compte. Quand Plannotator est installé, il ajoute aussi une ligne au `CLAUDE.md` du compte, pour que les agents lisent
  l'adresse d'une relecture au lieu de supposer un port : « Never pick or assume a Plannotator port: read the review's
  URL (`url`) in `~/.plannotator/sessions/<pid>.json`. » Une ligne qui cite déjà `~/.plannotator/sessions` ou
  `PLANNOTATOR_PORT`, modifiée ou non, est laissée telle quelle et rien n'est ajouté. Avec plusieurs comptes, la fenêtre
  Volchan's Herd les liste sous Claude Code dans [Agents](docs/volchan-herd.fr.md#agents), chacun avec une case, tous
  cochés par défaut : le setup va dans ceux qui sont cochés et sort des autres. Un compte trouvé plus tard reçoit les
  réglages à l'installation ou à la mise à jour suivante.
- La [barre de session](docs/session-bar.fr.md) nomme le compte d'une session Claude Code (son organisation) quand il
  y en a plusieurs.
- La [feuille de temps](docs/timesheet.fr.md) les liste dans ses réglages Agent, chacun avec son accès à Atiméüs, et
  appelle Atiméüs avec celui choisi.
- Claude Code tourne sous le compte par défaut avec `CLAUDE_CONFIG_DIR` effacé (sur macOS, le régler sur `~/.claude`
  est une autre connexion), sous les autres avec la variable réglée. Une session prend ce que son environnement
  contient au lancement de `claude` : l'export d'un profil shell, un outil comme direnv ou mise, ou les règles par
  dossier ci-dessous.

### Compte par dossier

La page [Comptes Claude](docs/volchan-herd.fr.md#comptes-claude) de Volchan's Herd donne un compte à des dossiers : un
agent lancé sous `~/work/acme` tourne sur `~/.claude-acme`, les autres dossiers sur le compte par défaut. Le dossier le
plus profond l'emporte. Les règles sont gardées par machine, machines distantes comprises (écrites depuis le Mac ou le
PC qui fait tourner Herdr, par son lien SSH), dans `~/.local/state/herdr/claude-accounts.json`.

- Elles s'appliquent partout où `claude` démarre : nouvel agent et Revive de Herdr, un terminal, le terminal d'un
  éditeur. La page écrit `claude-accounts.sh` (et `claude-accounts.ps1` sous Windows) à côté des règles, et une ligne
  en tête de `.zshenv`, `.bashrc` (quand bash sert), du premier de `.bash_profile` / `.bash_login` / `.profile` et des
  profils PowerShell le charge. La ligne finit par `# herdr claude accounts` ; la désinstallation la retire.
- Un `CLAUDE_CONFIG_DIR` réglé de l'extérieur (un export personnel, direnv, une commande lancée par
  `CLAUDE_CONFIG_DIR=… claude`) passe avant les règles.
- Une session Claude Code en cours garde son compte : les shells qu'elle lance (statusline, hooks, son outil Bash)
  ne suivent pas le dossier où ils tournent.
- Une autre façon qui choisit déjà le compte selon le dossier (direnv, mise, un hook dans un profil shell, un outil
  comme claudenv, le mod Claude Accounts) est nommée dans [Agents](docs/volchan-herd.fr.md#agents) et gardée : ses
  dossiers peuvent être copiés dans les règles, ses fichiers ne sont pas touchés. Les sélecteurs de compte (qui
  changent qui est connecté à un même dossier de config) laissent les règles désactivées par défaut : ensemble, un
  dossier peut s'ouvrir sur le mauvais compte.
- Un compte donné à un dossier reçoit les réglages du setup (`--claude-on`). fish n'est pas couvert.

## Mods externes

Certains mods viennent d'autres projets : filetree, file-icons, session-bar, git-graph, auto-title et les mods
islands avec leur disposition (liste et commits dans `home/upstream.json`). Ils ne sont pas copiés dans ce dépôt :
l'installeur télécharge chacun depuis son dépôt d'origine au commit enregistré, le garde dans
`~/.cache/herdr-upstream`, puis applique les modifications du setup (`setup/patches/`). Ce que le setup change dans
chacun est décrit dans sa documentation.

## Ligne de commande

À lancer depuis le clone (`python` sur Windows).

| Commande | Ce qu'elle fait |
|----------|-----------------|
| `install.sh` / `install.ps1` | Première installation, ou réinstallation des mêmes mods |
| `python3 setup/configure.py --list` | Lister les mods optionnels et leurs identifiants |
| `python3 setup/configure.py --add a,b` | Installer ces mods optionnels |
| `python3 setup/configure.py --never a,b` | Ne plus proposer ces mods |
| `python3 setup/configure.py --agents claude,codex --main claude` | Choisir les agents avec lesquels le setup travaille |
| `… --claude-accounts ~/.claude,~/.claude-work` | Avec `--agents` : les comptes Claude Code dans lesquels le setup va (voir [Plusieurs comptes Claude Code](#plusieurs-comptes-claude-code)) |
| `python3 setup/configure.py --claude-on ~/.claude-acme` | Ajouter les réglages du setup à ces comptes Claude Code (la page Comptes Claude le lance pour un compte donné à un dossier) |
| `python3 setup/configure.py --check` | Chercher une version plus récente (JSON) |
| `python3 setup/configure.py --update` | Mettre à jour, en gardant les mods installés et les choix précédents |
| `python3 setup/configure.py --doctor` | Afficher ce qui est installé et ce dont chaque mod a encore besoin (JSON) |
| `python3 setup/configure.py --uninstall [--restart]` | Revenir au dossier Herdr d'avant le setup |

Autres options : `--lang en|fr`, `--no-font`, `--home <dir>` (par défaut `$HERDR_APP_HOME` ou `~/.config/herdr-app`).
`--all` (installation) ajoute tous les mods optionnels que cette machine fait tourner et dont elle a les prérequis, sauf
timesheet (seulement sur demande). Une option inconnue s'arrête avec un message avant de modifier quoi que ce soit.

## Dépannage

- **L'installeur s'arrête avec `ACTION:`** : une étape manuelle est nécessaire (un mot de passe, une fenêtre
  système). L'effectuer, puis relancer la même commande.
- **Windows, la barre de session Claude Code reste vide** : le plugin d'origine `session-bar@herdr-mods` écrit dans
  `C:\c\Users\<nom>\…`. Le setup installe une copie corrigée, `session-bar@herdr-setup`. Si le plugin d'origine a été
  installé à la main, lancer `claude plugin uninstall session-bar@herdr-mods`. Donner à `claude` des chemins Windows avec
  `/`, pas `\`.
- **Windows, après un redémarrage, Herdr indique que le core existe mais « cannot access its pipe »** : Herdr sur
  une autre machine a démarré le core en SSH avant l'ouverture de session. Sans la garde du core (autorisation
  refusée à l'installation) : lancer `hc server stop` dans un terminal administrateur, puis **Retry** dans Herdr. Pour
  ajouter la garde, relancer l'installeur et accepter la demande. Avec la garde, ce qu'elle a fait est dans
  `%LOCALAPPDATA%\herdr-core\guard.log`.
- **`~/.local/bin` absent du PATH** (macOS, Linux) : l'installeur le signale ; l'ajouter au profil du shell. Sur
  Windows, ouvrir un nouveau terminal après l'installation.

## Versions

`VERSION` suit le format `YYYY.M.D.N` (date de publication, Nᵉ version du jour). Chaque version a un tag `v…` signé, une
release GitHub et une entrée dans [CHANGELOG.fr.md](CHANGELOG.fr.md) ([anglais](CHANGELOG.md)). Pour revenir à une
version : `git checkout v<version>` dans le clone, puis `python3 setup/configure.py` (réinstalle les mêmes mods).

## Contribuer

Signalements de bugs, idées et pull requests sont les bienvenus, en français ou en anglais : voir
[CONTRIBUTING.fr.md](CONTRIBUTING.fr.md) et le [code de conduite](CODE_OF_CONDUCT.md). Les questions vont dans les
[Discussions](../../discussions). Les pull requests ne sont pas fusionnées sur GitHub : une fois approuvées, elles
sont publiées dans la version signée suivante, qui cite leur auteur.

## Sécurité

Signaler les vulnérabilités en privé, jamais dans une issue publique : voir [SECURITY.fr.md](SECURITY.fr.md).

## Licence

[MIT](LICENSE) pour le contenu propre à ce dépôt. Les mods externes, les icônes et les polices gardent leur propre
licence : voir [THIRD_PARTY.md](THIRD_PARTY.md).
