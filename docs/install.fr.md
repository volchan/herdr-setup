# Installation

[English](install.md)

Chaque étape de l'installation, pour les deux commandes du [README principal](../README.fr.md#installation).

## 1. Prérequis

Seulement git. Le dépôt est public : le cloner et le mettre à jour ne demandent aucun compte GitHub. L'installeur
ajoute le reste (Python, Herdr, la police).

## 2. Cloner et lancer l'installeur

**macOS / Linux**

```sh
git clone https://github.com/volchan/volchan-herd.git ~/herdr-setup
~/herdr-setup/install.sh
```

**Windows** (PowerShell)

```powershell
git clone https://github.com/volchan/volchan-herd.git $HOME\herdr-setup; powershell -ExecutionPolicy Bypass -File $HOME\herdr-setup\install.ps1
```

Pas de git sur Windows ? Lancer `winget install Git.Git`, puis ouvrir une nouvelle fenêtre PowerShell. Sur un PC
qui fait tourner un serveur SSH, Windows demande une fois une autorisation pendant l'installation, pour ajouter
la garde du core (étape 6 ci-dessous).

Garder le clone là où il est : les mises à jour passent par lui.

## 3. Choisir la langue

La première étape demande **Langue / Language** : choisir avec les flèches, puis valider avec Entrée (la langue du
système est présélectionnée : le français sur un système en français, l'anglais sinon).
Ce choix fixe la langue de l'installeur et de chaque mod du setup, et il est conservé pour les mises à jour.
`--lang en` ou `--lang fr` saute la question.

## 4. Ce que fait l'installeur

1. Il installe ce qui manque : Herdr et herdr-core (scripts officiels de herdr.dev), git et Python 3
   (sur Windows, Git for Windows apporte aussi `sh` et `bash`). Il faut Python 3.9 ou plus récent et Herdr 0.1.21 ou
   plus récent (`min_herdr` dans `setup/mods.json`) ; avec un Herdr plus ancien, il s'arrête et demande de le mettre à jour.
2. Il sauvegarde le dossier Herdr actuel (voir [Sauvegardes](../README.fr.md#sauvegardes-et-fichiers-personnels)). La première
   installation remplace `settings.json` et `keys.json` par ceux du setup et le signale ; les précédents restent dans
   cette sauvegarde.
3. Il télécharge les mods externes depuis leurs dépôts d'origine, une ligne par mod
   (`Téléchargement de islands-agents depuis github.com/…`), et leur applique les modifications du setup.
4. Il copie la base du setup, installe la police JetBrainsMono Nerd Font et passe Herdr sur la disposition islands.
5. Il applique les agents de code trouvés (Claude Code, Codex, Copilot, Cursor, Gemini, OpenCode, Pi), Claude Code
   comme principal quand il est là ; Volchan's Herd › Agents les change.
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
   [Dépannage](../README.fr.md#dépannage)).

Il a besoin d'une connexion réseau. Hors ligne, il s'arrête avant de modifier quoi que ce soit.

Il se termine par un récapitulatif (`ok` pour ce qui est en place, `!` pour les fichiers remplacés), puis trois
lignes : la version installée, la suite (ouvrir Herdr : la fenêtre Volchan's Herd s'y ouvre une fois, pour choisir les mods) et le retour en
arrière (Volchan's Herd › Général › Désinstaller). Quand une étape demande une personne (un mot de passe, une
fenêtre système), il la décrit en une phrase, puis donne la commande à relancer.

## Mêmes mods qu'une autre machine

Sur une deuxième machine, l'installeur peut reprendre les mods optionnels d'une machine qui a déjà le setup, et sa
langue. Copier le `setup.json` de cette machine (dans son dossier Herdr), puis le donner à l'installeur :

```sh
scp build-box:.config/herdr-app/setup.json ~/build-box.json
~/herdr-setup/install.sh --like ~/build-box.json
```

Nommée d'après la machine, la copie donne la première ligne : `Même sélection que sur build-box : …`. Il installe ensuite ces mods, sauf ceux que ce système ne fait
pas tourner (DevPod et Timesheet seulement sur macOS). Les agents sont ceux de cette machine, trouvés ici. Les autres
mods restent proposés dans Volchan's Herd. Une machine dont le setup est plus ancien que cette option est lue aussi,
d'après les mods décidés.
Sans copie, l'accueil de Volchan's Herd propose le même choix pour une machine que Herdr connaît déjà.

## Installer avec un agent

Donner ce dépôt à un agent de code (Claude Code, par exemple) et lui demander d'« installer ce setup ». Il suit
[INSTALL.md](../INSTALL.md), qui s'exécute sans question interactive et ne demande que ce que l'agent ne peut pas faire
lui-même.
