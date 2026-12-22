# Fenêtre Volchan's Herd

[English](volchan-herd.md)

La fenêtre Volchan's Herd est l'accueil du setup. Elle montre ce qui reste à régler (agents de code, connexion GitHub,
agendas, capteurs, machines distantes) et le fond d'écran, installe les mods optionnels écartés plus tôt, bascule chaque mod du setup
entre l'anglais et le français, et donne le chemin du retour vers le dossier Herdr d'avant le setup.

![La fenêtre Volchan's Herd après une première installation](images/volchan-herd-welcome.png)

## Où la trouver

- **Bouton du rail** : l'icône de paquet en bas du rail, intitulée **Volchan's Herd** (entre Docker et
  **Mises à jour**). L'icône prend la couleur d'accent avec un petit point quand quelque chose demande encore une
  action (aucun agent choisi, GitHub non connecté, etc.).
- **Automatiquement** :
  - juste après une première installation ;
  - au lancement, quand une installation démarrée depuis cette fenêtre a été interrompue par un rechargement, pour
    pouvoir la suivre jusqu'au bout ;
  - sous forme de **dialogue de machine distante**, plus petit, la première fois qu'un space s'ouvre sur une machine
    distante que le setup ne connaît pas encore (voir [Dialogue de machine distante](#dialogue-de-machine-distante)).
- **Depuis Mises à jour** : la ligne **Catalogue du setup**, le bouton **Ouvrir le catalogue** et la ligne « les
  autres mods du setup sont dans le catalogue » ouvrent cette fenêtre.

Elle s'ouvre comme une fenêtre déplaçable au-dessus de l'application assombrie. La faire glisser par son en-tête.
La fermer avec **Échap**, le bouton **x**, **Plus tard**, ou un clic sur la zone assombrie autour.

## Prérequis

- Le setup installé avec son installeur (la fenêtre lit le clone du dépôt du setup et lance `setup/configure.py` avec
  Python 3 : `python3`, ou `python` sur Windows).
- macOS, Linux ou Windows. Les textes disent « ce Mac » sur macOS et « ce poste » ailleurs.
- La ligne GitHub a besoin de `gh` ; la ligne des capteurs a besoin du mod Stats machine ; la désinstallation a
  besoin de la sauvegarde faite à la première installation.

## Fonctionnalités

### En-tête

- L'icône, le nom **Volchan's Herd** et, dessous, une ligne d'état colorée selon l'état :
  - **Lecture du setup…** pendant le chargement ;
  - **Installation de N mods**, puis **N mods installés** ;
  - **L'installation de {mod} a échoué, rien n'a été appliqué** (rouge) ;
  - **Base installée. Aucun agent trouvé** (ambre) ;
  - **Base installée. N réglages à faire** ;
  - **Base installée. Choisir les mods optionnels** ;
  - **Setup terminé, déjà actif** (vert) quand il ne reste rien.
- La version du setup installée, à droite.
- **Sélecteur de langue** (infobulle **Langue des mods du setup**) : choisir **EN** ou **FR**. Chaque mod du setup se
  redessine aussitôt dans cette langue, et le choix est conservé pour les mises à jour. Certains libellés des projets
  d'origine des mods externes n'existent qu'en anglais (la page de chaque mod les signale).
- **x** pour fermer.

### À configurer

#### Agents

La première carte liste les agents de code trouvés sur cette machine (Claude Code, Codex, Pi, oh-my-pi, Cursor, Gemini,
Copilot, OpenCode) et permet de choisir avec lesquels le setup travaille.

- **Recherche des agents…** avec deux lignes provisoires pendant la recherche.
- **Un agent trouvé** : « {agent} trouvé. Le setup le règle » et un bouton **Utiliser {agent}**.
- **Plusieurs trouvés** : **Agents de ce Mac** (ou **de ce poste**), « N trouvés. Le setup règle ceux qui sont
  cochés ». Chaque ligne a une case à cocher, l'icône et le nom de l'agent, et ce que le setup apporte pour lui, par
  exemple Claude Code : « Barre de session, pages ouvertes ici, Revive » ; Codex : « Revive. Pages : lien à cliquer ».
  - Avec deux agents cochés ou plus, chaque ligne cochée reçoit un bouton radio **Principal**. L'agent principal est
    celui des actions qui n'en prennent qu'un, comme la résolution d'un conflit de mod dans
    [Mises à jour](mod-updates.fr.md).
  - **Utiliser ces N agents** applique le choix. Le bouton est désactivé, avec l'infobulle **Cocher au moins un
    agent**, quand rien n'est coché.
- **Voir les autres agents** / **Masquer les agents pas installés** affiche ou masque les agents que le setup connaît
  mais qui ne sont pas installés ici (estompés, **Pas installé**), et combien d'autres agents Herdr connaît sans réglage du setup.
- **Aucun agent** : une carte ambre **Aucun agent de code sur ce Mac** : Herdr fonctionne sans, mais Revive et la
  résolution des conflits de mods ont besoin d'un agent. **Vérifier à nouveau** relance la recherche après
  l'installation d'un agent.
- **Après application** : une coche, « {agent} réglé » ou « N agents réglés », la liste (l'agent principal marqué
  « (principal) ») et **Appliqué, déjà actif**. **Modifier** rouvre le choix. Dessous, une ligne par agent que le
  setup ne peut pas gérer complètement, par exemple « Codex : pas de barre de session ; les pages ne s'ouvrent pas
  seules, le lien reste cliquable ».
- Si l'application échoue : **Agents non appliqués :** suivi de l'erreur.

La première fois, les agents déjà choisis et toujours installés sont cochés ; sinon, tous les agents installés le
sont.

#### Lignes à configurer

Chaque ligne est une carte avec une icône, un titre, un court texte et un bouton. Une ligne terminée affiche une
coche verte à la place (la ligne Fond d'écran affiche un petit aperçu). Une ligne ajoutée par un mod qui vient d'être installé porte une pastille **nouveau** ; les lignes
facultatives portent **Facultatif**.

| Ligne | Affichée quand | Bouton | État terminé |
|-------|----------------|--------|--------------|
| **Connecter GitHub** | `gh` est installé et Pull requests ou Projet GitHub est installé, mais `gh` n'est pas connecté | **Connecter** : ferme la fenêtre et ouvre en bas un terminal qui lance `gh auth login` | **GitHub connecté** |
| **Choisir les agendas** | Calendrier du jour est installé | **Choisir** : ouvre la fenêtre de réglage des agendas | **N agendas actifs**, bouton **Modifier** |
| **Installer les capteurs** (facultatif) | Stats machine est installé et les outils de température et de ventilateurs manquent (`macmon` et iSMC sur macOS, `sensors` sur Linux, LibreHardwareMonitor sur Windows) | **Installer** : demande le mot de passe administrateur | S'ils ont été refusés dans Stats machine : **Capteurs pas installés**, une ligne discrète sans bouton |
| **Choisir les agents de {machine}** | Le choix des agents a été remis à plus tard pour une machine distante | **Choisir** : ouvre le dialogue de machine distante | |
| **Fond d'écran** | Toujours, en dernier | **Modifier** : ouvre la [fenêtre Fond d'écran](background-settings.fr.md) à la place de celle-ci | Toujours réglée : un petit aperçu du fond d'écran (la couleur du thème quand il n'y en a pas) et **Image, remplit la fenêtre**, **Image, ajustée à la fenêtre** ou **Couleur du thème** |

![La ligne Fond d'écran à la fin de la liste À configurer](images/volchan-herd-wallpaper.png)

### Machines distantes

Affichée dès qu'au moins une machine distante a un choix enregistré. Une ligne par machine : son nom, puis
« {agents}. Choix noté » ou **Aucun agent. Le space fonctionne sans**, et un bouton **Modifier** (ou **Vérifier à
nouveau**) qui ouvre le dialogue de machine distante.

### Mods optionnels

![Mods optionnels, dont un avec un prérequis manquant](images/volchan-herd-optional-mods.png)

- **Lecture des mods installés…** jusqu'à la réponse de la vérification.
- Les mods déjà installés, sous forme de petites pastilles (ceux qui viennent d'être installés ont une bordure verte).
- Une grille de cartes, une par mod optionnel non installé, uniquement pour les mods qui fonctionnent sur ce système.
  Chaque carte a :
  - une icône, un nom, un identifiant et une description de deux lignes ;
  - sa provenance : **Téléchargé depuis {repo}, modifications du setup appliquées** pour les mods externes, ou
    **Mod du setup** ;
  - ses prérequis : « {outil} trouvé » en vert, « {outil} introuvable » en rouge, ou **Aucun prérequis** ;
  - un choix à trois positions **Installer** / **Plus tard** / **Jamais**.
- **Plus tard** et **Jamais** sont enregistrés tout de suite. **Installer** attend le bouton du pied de fenêtre.
- Quand un prérequis manque, **Installer** est grisé (infobulle « {outil} introuvable sur ce poste ») et la carte
  démarre sur **Plus tard**. Pendant une installation, tous les choix sont verrouillés (infobulle **Une installation
  est en cours**).
- **Tous les mods optionnels sont installés** quand il n'en reste aucun. Une note rappelle que les mods sur
  **Plus tard** et **Jamais** restent dans la liste : un mod peut être installé à tout moment.

### Progression de l'installation

Un clic sur **Installer N mods** remplace le corps de la fenêtre par une ligne par mod, dans l'ordre de traitement :
d'abord les mods fournis avec le setup, puis chaque téléchargement, puis la copie. Rien ne redémarre ; chaque mod est
actif dès qu'il est installé.

![Installation de trois mods](images/volchan-herd-install.png)

- États d'une ligne : **En file**, **En attente du téléchargement**, **Téléchargement depuis {repo}…**,
  **Téléchargé, en attente de l'installation**, **Fourni avec le setup, prêt**, **Installation de {mod}…**, puis
  **Téléchargé depuis {repo}, modifications du setup appliquées. Déjà actif** ou **Mod du setup, installé. Déjà
  actif**.
- Le pied de fenêtre dit ce qui se passe : **Préparation…**, **Préparation des mods de base…**, **Téléchargement 2 sur
  3 : {nom}…**, **Copie des mods et mise en place…**. Le bouton principal affiche **Installation…** et est désactivé.
- Quand tout est fini : **Tous les mods choisis sont installés et déjà actifs** et un bouton **Suivant**, qui ramène à
  la vue normale avec les lignes à configurer des nouveaux mods.
- Un mod en échec affiche **Échec, rien n'a été appliqué** avec un bouton **Réessayer**, et une carte qui explique :
  - pas de réseau : « {mod} n'a pas été téléchargé. {repo} ne répond pas : pas de connexion. Rien n'a été appliqué
    pour ce mod, les N autres sont installés. » ;
  - autre erreur : « {mod} n'a pas été installé », l'erreur, et « Rien n'a été appliqué pour ce mod. »
- Une installation sans progression pendant 15 minutes (machine en veille, processus arrêté) s'affiche ainsi :
  **Installation interrompue (machine en veille ou processus arrêté). Rien n'est perdu : relancer l'installation.**

Les agents cochés mais pas encore appliqués sont enregistrés en même temps que les mods.

### Sauvegarde du setup précédent

Affichée quand la sauvegarde faite avant la première installation existe
(`~/.config/herdr-app.backup-before-volchan-herd`).

- La version installée, le chemin de la sauvegarde, « Config Herdr d'avant le setup, copiée avant tout changement,
  jamais effacée », et **Ouvrir le dossier** (l'ouvre dans le Finder, l'Explorateur ou le gestionnaire de fichiers).
- **Désinstaller le setup** (rouge) ouvre une carte de confirmation, **Revenir à la config d'avant le setup ?** : le
  dossier d'avant est remis en place, puis Herdr redémarre ; le dossier actuel est gardé à côté, dans
  `herdr-app.removed-<date>` (rien n'est supprimé) ; les ajouts du setup à Claude Code sont retirés (sur Windows, aussi
  les tâches de la garde du core, voir la section installeur du README). Choisir **Annuler** ou
  **Désinstaller et redémarrer** (**Désinstallation…** pendant l'opération). Une erreur s'affiche en rouge à côté du
  bouton. Le bouton est désactivé pendant une installation.

![La section Sauvegarde du setup précédent avec la confirmation de désinstallation](images/volchan-herd-uninstall.png)

### Pied de fenêtre

- À gauche : **Échap pour fermer**.
- À droite : un bouton principal, le premier qui s'applique : **Installation…** (désactivé), **Suivant**,
  **Installer N mods** (avec le décompte « N à installer, N plus tard, N jamais »), l'action de la première ligne
  ouverte (par exemple **Connecter GitHub**, **Choisir les agendas**), ou **Fermer**.
- **Plus tard** ferme la fenêtre quand des mods ou des lignes attendent encore.

### Dialogue de machine distante

Une fenêtre plus petite qui s'ouvre la première fois qu'un space tourne sur une machine distante (ajoutée avec
**Ajouter une machine**) que le setup ne connaît pas encore. Elle demande avec quels agents de cette machine le setup
travaille, une fois par machine et par session.

![Dialogue de machine distante](images/volchan-herd-remote.png)

- En-tête : une icône de serveur, **Premier lancement sur {machine}** (ou « Recherche des agents sur {machine}… »)
  et une pastille avec le nom de la machine (infobulle **Machine distante**).
- **Le choix est seulement noté : rien ne s'installe ni ne change, ni sur cette machine ni ici.**
- La même carte d'agents que plus haut, pour cette machine (« Agents de {machine} »). Pendant la recherche : **Le
  space est déjà ouvert, rien n'attend ce choix**. Aucun trouvé : **Aucun agent de code sur {machine}**, « Le space
  fonctionne sans. Une fois un agent installé sur cette machine, Vérifier à nouveau le trouve. »
- Pied de fenêtre : **Plus tard** et **Utiliser {agent}** / **Utiliser ces N agents** ; sans agent : **Vérifier à
  nouveau** et **Fermer**.
- **Plus tard**, **Échap** ou **x** sans choix le remet à plus tard : une ligne **Choisir les agents de {machine}**
  attend alors dans la fenêtre principale.

## Réglages

Tout se règle depuis la fenêtre elle-même. La langue et les choix sont stockés dans `~/.config/herdr-app/setup.json`
(`lang`, `agents`, `main_agent`, `later`, `never`). Les mêmes choix sont disponibles en ligne de commande : voir le
[README](../README.fr.md#ligne-de-commande).

## Dépannage

- **Les sections restent vides / « Lecture du setup… » ne disparaît pas** : la fenêtre a besoin du clone du dépôt du
  setup (le dossier d'où l'installation a été faite) et de Python 3. Si le clone a été déplacé ou supprimé, le cloner
  à nouveau et relancer l'installeur.
- **« Base installée. Aucun agent trouvé »** : aucun agent de code pris en charge n'est dans le `PATH`. En installer
  un, puis cliquer sur **Vérifier à nouveau**.
- **Une installation affiche « Installation interrompue »** : la machine s'est mise en veille ou le processus a été
  arrêté. Rien n'a été appliqué pour les mods inachevés ; les choisir à nouveau et cliquer sur **Installer N mods**.
- **« {mod} n'a pas été téléchargé »** : le dépôt d'origine du mod n'a pas répondu. Vérifier la connexion, puis
  cliquer sur **Réessayer**.
- **Pas de section « Sauvegarde du setup précédent »** : la sauvegarde d'avant la première installation est absente,
  il n'y a donc rien à restaurer depuis cette fenêtre.
- **Cliquer sur la zone assombrie du dialogue de machine distante** le ferme sans rien enregistrer : la question
  revient à la session suivante. Utiliser **Plus tard** pour la garder sous forme de ligne.

<!-- IMAGES:
volchan-herd-welcome.png: the full window right after a first install, English, dark theme. Header "Base installed. 2 settings to do". Agents card with three agents found (Claude Code, Codex, Pi), Claude Code and Codex checked, Claude Code selected as Main, hint line visible. Row "Connect GitHub", then the settled "Wallpaper" row (preview of the setup's wallpaper, "Image, fills the window", Change). Optional mods below (pills, then the first cards, cut off by the window). Footer: "Later" and "Install 3 mods" with the count line.
volchan-herd-optional-mods.png: the Optional mods section only: installed mods as pills (one with the green "just installed" border), then 4 cards; one card (DevPod controls) with "devpod not found" in red and Install greyed out (no tooltip shown); one card on Never; one on Install. Footnote visible.
volchan-herd-install.png: install in progress for 3 mods (File tree, Git graph, Today's calendar): one row "Comes with the setup, ready", one "Downloading from github.com/acme/…" (File tree), one "Waiting for the download" (Git graph); footer "Download 1 of 2: File tree…" and the disabled "Installing…" button.
volchan-herd-uninstall.png: the "Previous setup backup" section with the path ~/.config/herdr-app.backup-before-volchan-herd, "Open folder", and the red confirmation card "Go back to the config from before the setup?" with Cancel and "Uninstall and restart".
volchan-herd-wallpaper.png: the full window with every row settled but one, English: "Claude Code set up", "Choose the agents on build-box" (to do), "GitHub connected", "2 calendars active", then "Wallpaper" with the preview of the setup's wallpaper, "Image, fills the window" and Change; optional mods all installed. Footer "Later" and "Choose".
volchan-herd-remote.png: the remote machine dialog for a machine named "build-box": header "First launch on build-box", machine chip, intro line, two agents found (Claude Code checked, Codex unchecked), footer "Later" and "Use Claude Code".
-->
