# Mises à jour

[English](mod-updates.md)

La fenêtre Mises à jour garde à jour le setup et les mods externes qu'il utilise. Elle signale la sortie d'une nouvelle
version de Volchan's Herd et ce qui a changé, liste chaque mod externe suivi par le setup avec ce qui a changé à son
origine, permet de relire le code entrant avant sa fusion avec les modifications du setup, et confie les conflits à un
agent de code. Chaque mise à jour est appliquée sans redémarrer Herdr, après une sauvegarde.

Les mods externes ne sont fusionnés que sur l'ordinateur qui publie le setup, reconnu à la clé privée qui signe ses
versions (aucun réglage ni fichier ne la remplace). Toutes les autres copies les reçoivent
avec les mises à jour du setup : la fenêtre n'y montre que le setup, et les fichiers modifiés localement, mods
externes compris, sont gardés et fusionnés à chaque mise à jour, avec un agent pour les lignes modifiées des deux
côtés.

![La fenêtre Mises à jour : une mise à jour du setup, des mods à relire et un conflit](images/mod-updates-review.png)

## Où la trouver

- **Bouton du rail** : **Mises à jour** (icône de flèches circulaires), en bas du rail. Quand quelque chose attend,
  l'icône prend la couleur d'accent et affiche un **badge numérique** : le nombre de mods externes ayant une mise à jour (sur l'ordinateur qui publie le setup), plus
  un si une nouvelle version du setup ou de nouveaux mods optionnels sont sortis.
- **Notification** : quand une nouvelle version du setup est publiée, une notification **Mise à jour de
  Volchan's Herd** / « Version {latest} disponible (installée : {current}) » apparaît pendant 15 secondes. **Ouvrir** ouvre cette
  fenêtre.

![Le bouton Mises à jour avec son badge, et la notification de mise à jour](images/mod-updates-rail-badge.png)

Elle s'ouvre comme une fenêtre déplaçable au-dessus de l'application assombrie. **Échap**, le bouton **x** ou un clic
sur la zone assombrie la ferme.

## Prérequis

- Le setup installé avec son installeur (un clone du dépôt du setup), Python 3 et git.
- Une connexion réseau : le dépôt du setup et les dépôts d'origine des mods externes sont récupérés sur GitHub. Le dépôt du setup
  est privé : cette machine a donc besoin d'une connexion GitHub pour git (`gh auth login`, puis
  `gh auth setup-git`).
- Résoudre un conflit avec un agent demande l'un des agents de code choisis dans la
  [fenêtre Volchan's Herd](volchan-herd.fr.md).
- macOS, Linux ou Windows.

## Fonctionnalités

### Comment le setup cherche les mises à jour

- **Version du setup** : chaque copie installée interroge le dépôt du setup toutes les 10 minutes (2 minutes après une
  vérification en échec). Une nouvelle version fait apparaître le badge et la notification, une fois par version.
- **Mods externes** (sur l'ordinateur qui publie le setup) : vérifiés à l'ouverture de cette fenêtre (et avec **Vérifier à nouveau**). Chaque mod est
  vérifié séparément : une origine qui ne répond pas ne bloque pas les autres.

### Disposition

Deux colonnes : la liste à gauche, le détail de l'élément sélectionné à droite. **↑** et **↓** déplacent la sélection.

### En-tête

- Le titre **Mises à jour** et une phrase colorée selon l'état, par exemple **Tout est à jour**, **3 mises à jour
  disponibles, 1 vérification impossible**, **1 conflit, 2 mises à jour prêtes**, **Vérification de 9 éléments, chacun
  de son côté**, **De nouveaux mods sont proposés**, **Setup appliqué, déjà actif**, **La vérification a échoué**.
- À droite : « 3 sur 9 » pendant la vérification, puis « vérifié à l'instant » ou « vérifié il y a 5 min ».
- **Vérifier à nouveau** (flèches circulaires) relance les vérifications. **x** ferme.

### La liste

- La carte **Volchan's Herd**, en premier : son état et une courte ligne, par exemple « 2026.12.20.22 ·
  vérification… », « vers 2026.12.21.1 », « 2 versions », « 1 mod proposé », « {version}, à jour »,
  **Mise à jour…**, « {version}, appliqué, déjà actif » avec une pastille **fait**, **Vérification impossible**. Elle
  a une bordure d'accent quand elle demande une action.
- **Catalogue du setup** (infobulle **Ouvrir Volchan's Herd**) : combien de mods du setup existent et combien ne sont
  pas installés, avec une pastille « N nouveaux » quand une version apporte de nouveaux mods. Un clic ouvre la
  [fenêtre Volchan's Herd](volchan-herd.fr.md).
- Les mods ajoutés pendant cette session, en retrait sous un trait d'accent, avec une pastille **nouveau**.
- **Mods suivis (N)** : une ligne par mod externe. Chaque ligne montre une marque d'état, le nom, une courte ligne et
  parfois une pastille :
  - pastille **vérification…** : la ligne est grisée et montre le dernier état connu jusqu'à la réponse de l'origine ;
  - à jour : une marque verte, « Identique à l'origine » ou « N modifications du setup » ;
  - mise à jour disponible : « N commits, N fichiers », avec une pastille **À relire** (ambre) qui devient **Relu**
    (vert) une fois son code consulté ;
  - **Recherche de conflits…**, puis **Conflit sur {fichiers}** ;
  - **En file**, **En cours**, **Appliqué, déjà actif**, **Échec, rien n'a été appliqué**, **Vérification
    impossible**.

La carte du setup est sélectionnée à l'ouverture de la fenêtre.

### Mise à jour du setup

Sélectionner la carte **Volchan's Herd**.

![Une nouvelle version du setup avec son journal des modifications et un mod proposé](images/mod-updates-setup.png)

- **Vérification de la version publiée…** pendant la vérification, avec une explication de l'ordre (le setup
  s'installe avant les mods, puis chaque mod se vérifie à partir de sa nouvelle version).
- **À jour** : « {version}, à jour », le moment de la vérification, combien de mods du setup sont installés et combien
  d'autres sont dans le catalogue, et **Ouvrir le catalogue**.
- **Mise à jour disponible** : le saut « {current} vers {latest} », un bouton **Mettre à jour**, et **Ce qui change** :
  le journal des modifications de chaque version intermédiaire, dans la langue du setup. Une note qui commence par un domaine
  (« Docker : … ») affiche ce domaine comme une petite étiquette.
- **Modifications d'ici** : la liste des fichiers du setup modifiés localement, mods externes compris, s'il y en a,
  affichée même avant la sortie d'une nouvelle version. Ils sont gardés et fusionnés avec la nouvelle version.
- **Conflits locaux** : quand les modifications locales et la nouvelle version touchent les mêmes lignes, une carte
  ambre « N fichiers modifiés ici entrent en conflit avec la nouvelle version ». Rien n'a été modifié. Les fichiers à
  fusionner sont listés, et **Résoudre avec {agent}** ouvre l'agent pour fusionner les deux ; **Mettre à jour** reprend
  ensuite sa fusion.
- **Mods proposés** / **Nouveau avec cette version** : une carte par mod optionnel avec **Installer** / **Plus tard** /
  **Jamais** (Installer par défaut). **Plus tard** le repropose à la prochaine version ; **Jamais** ne le propose plus
  (il reste installable depuis le catalogue). Quand il n'y a pas de nouvelle version mais des mods proposés,
  **Appliquer mes choix** applique ces seuls choix.
- **Mise à jour…** : « Sauvegarde, puis application. Rien ne redémarre ».
- **Appliqué** : « Appliqué, déjà actif, sans redémarrer Herdr. Sauvegarde conservée » ; les mods ajoutés par cette
  version sont listés (un clic en sélectionne un) et rejoignent la liste avec une pastille **nouveau**.
- **Échec** : **Échec, rien n'a été appliqué**, un bouton **Réessayer** et l'erreur.

### Relire un mod externe

Sélectionner un mod qui a une mise à jour.

![Le code entrant d'un mod, affiché et marqué Relu](images/mod-updates-diff.png)

- Le sous-titre résume : « N fichiers changés à l'origine, N modifications du setup conservées, N touchés des deux
  côtés ».
- Un mod à jour (ou en cours de vérification, ou dont la vérification a échoué) affiche à la place **Origine** (dépôt et chemin), **Version copiée** (le commit dont vient la copie installée) et **Modifications du
  setup** (« N fichiers modifiés par le setup, gardés à chaque mise à jour », ou **Aucune : le mod est identique à
  l'origine**).
- **Ce qui change (N commits)** : jusqu'à 6 commits (hash court, sujet, date), puis « et N autres ».
- **Fichiers** : jusqu'à 12 fichiers, chacun étiqueté **nouveau**, **fusionné**, **identique**, **retiré** ou
  **conflit**.
- **Code d'origine qui sera fusionné** : le diff entrant en couleur (jusqu'à 400 lignes), en entier : le panneau
  défile pour tout lire. Une fois affiché, une marque en forme d'œil indique **Relu** et la pastille de la ligne
  devient verte.
- **Mettre à jour** est désactivé tant que le code n'a pas été affiché (infobulle **Le code d'origine doit s'afficher
  d'abord**). Il sauvegarde le mod et fusionne l'origine avec les modifications du setup ; le mod se recharge ensuite
  tout seul. Puis : « N fichiers mis à jour. Appliqué, déjà actif, sans redémarrer Herdr », avec le chemin de la
  sauvegarde.
- Un mod dont l'origine n'a pas changé : **À jour : l'origine n'a rien changé depuis la dernière mise à jour**.

### Conflits

Quand l'origine et les modifications du setup ont touché les mêmes lignes d'un mod :

![Un conflit, avec le bouton Résoudre avec Claude Code](images/mod-updates-conflict.png)

- État ambre **Conflit sur {fichiers}. Rien ne sera appliqué pour ce mod**. Les autres mods peuvent toujours être mis
  à jour.
- **Résoudre avec {agent}** (l'agent principal) : l'agent s'ouvre dans une fenêtre par-dessus celle-ci, sur
  l'ordinateur où tourne Herdr (jamais la machine du space à l'écran), dans le dossier du setup. La fenêtre des mises à
  jour reste ouverte dessous et vérifie à nouveau d'elle-même chaque fois que l'agent s'arrête de travailler. La barre de la fenêtre de l'agent suit
  son premier message : **La consigne part dès que {agent} est prêt**, **{agent} pose d'abord une question : la
  consigne suit** tant qu'une question (faire confiance au dossier) attend une réponse, puis **Consigne envoyée**. Ce
  message lui demande de résoudre le conflit ; il voit les deux versions et propose une fusion à valider. **Garder en
  onglet** déplace l'agent dans un onglet ; la croix ferme la fenêtre et laisse l'agent tourner. La flèche à côté du
  bouton ouvre **Résoudre avec un autre agent** avec les autres agents choisis. Si l'agent ne peut pas démarrer, une
  notification dit pourquoi.
- Aucun agent installé : **Résoudre avec un agent** est désactivé (**Aucun agent de code installé : la fusion se fait
  à la main**).
- Après une mise à jour en échec, les fichiers sont mis de côté dans `~/.config/herdr-app/.merge/<mod>`.

### Tout mettre à jour

Le bouton principal du pied de fenêtre **Tout mettre à jour (N)** met à jour le setup d'abord (si une nouvelle version
est sortie), puis chaque mod relu sans conflit, l'un après l'autre. Les lignes passent de **En file** à **En cours**
puis à **Appliqué, déjà actif**.

- Désactivé pendant qu'une opération tourne (**Une mise à jour est en cours**) ou quand aucun mod n'a été relu
  (**Relire le code d'un mod pour pouvoir le mettre à jour**).
- La ligne du pied de fenêtre dit ce qui reste : « {mods} attend d'être relu », « {mods} est mis de côté, le reste
  peut partir », **Tout est relu**.
- Quand il n'y a rien à faire, le bouton devient simplement **Fermer**.

## Réglages

Aucun dans la fenêtre. Les choix pour les mods proposés sont stockés avec les autres dans
`~/.config/herdr-app/setup.json`. Les mêmes vérifications existent en ligne de commande :
`python3 setup/configure.py --check`, puis `--update` (voir le [README](../README.fr.md#mises-à-jour)).

## Dépannage

- **« Impossible de vérifier le setup »** avec « Accès au dépôt du setup refusé » : le dépôt est privé et cette machine
  n'a pas de connexion GitHub pour git. Lancer `gh auth login`, puis `gh auth setup-git`, puis **Vérifier à nouveau**.
- **« L'origine de ce mod ne répond pas »** (carte rouge, **Vérification impossible**) : le dépôt d'origine du mod n'a
  pas répondu en 30 secondes. Le dernier état connu est conservé et les autres mods ne sont pas touchés. Cliquer sur
  **Réessayer** dans un moment. Le détail de l'erreur sous la carte peut être en français, quelle que soit la langue du setup.
- **Tout mettre à jour reste désactivé** : ouvrir chaque mod marqué **À relire** pour que son code s'affiche une fois.
- **« Conflit sur … »** et aucun agent : installer l'un des agents pris en charge, le choisir dans la
  [fenêtre Volchan's Herd](volchan-herd.fr.md), puis revenir ; ou fusionner les fichiers à la main.
- **Le badge compte des mods mais la liste dit à jour** : le badge est actualisé après une vérification. Ouvrir la
  fenêtre et laisser la vérification se terminer.
- **« Impossible de lire l'état des mods »** : la liste des mods externes du setup (`upstream.json`) est absente ou
  corrompue. Relancer l'installeur depuis le clone.

<!-- IMAGES:
mod-updates-review.png: the whole window, English. Left: Volchan's Herd card "2 versions", Setup catalogue row "12 mods, all installed", Tracked mods (11): filetree and auto-title "To review", git-graph in conflict, the rest up to date. Right: the setup update (versions, one changed file, changelog). Footer: "git-graph is set aside, the rest can go ahead", "Update all (1)".
mod-updates-setup.png: Volchan's Herd card selected with an update: "2026.12.20.22 to 2026.12.21.1", Update button, What changes with notes for two versions (area labels), "Changes made here" listing one file, and a "New with this version" card (port-forward) with Install / Later / Never.
mod-updates-diff.png: the whole window, English, with fictive external mods (origins acme-tools/herdr-notes and acme-tools/herdr-kanban). "notes" selected with an update: subtitle "3 files changed at the origin, 2 setup changes kept, 1 touched on both sides", 3 commits, Files icons/pin.svg new / main.js merged / search.js new, the coloured diff block with the "Reviewed" eye mark (row chip Reviewed; the pane scrolls to the rest of the diff), Update enabled. Header "1 conflict, 2 updates ready"; left: Volchan's Herd card "2 versions", Setup catalogue "12 mods, all installed", Tracked mods (11) with kanban in conflict; footer "kanban is set aside, the rest can go ahead", "Update all (2)".
mod-updates-conflict.png: the detail pane of a tracked mod in conflict (fictive "kanban"): amber "Conflict in main.js. Nothing will be applied for this mod", the Resolve with Claude Code button (one agent chosen, so no menu arrow), the explanation, What changes (2 commits), Files main.js conflict / move.js new, and the start of the Origin code block (the pane scrolls to the rest).
mod-updates-rail-badge.png: two crops side by side: the rail foot with the Updates icon and a number badge, and the "Volchan's Herd update" notification with its Open button.
-->
