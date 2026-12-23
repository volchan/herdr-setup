# Mises à jour

[English](mod-updates.md)

La fenêtre Mises à jour garde à jour le setup et les mods externes qu'il utilise. Elle signale la sortie d'une nouvelle
version de Volchan's Herd et ce qui a changé, liste chaque mod externe suivi par le setup avec ce qui a changé à son
origine, permet de relire le code entrant avant sa fusion avec les modifications du setup, et confie les conflits à un
agent de code. Chaque mise à jour est appliquée sans redémarrer Herdr, après une sauvegarde.

Les mods externes ne sont fusionnés que sur l'ordinateur qui publie le setup, reconnu à la clé qui signe ses
versions : la clé privée `~/.ssh/herdr-setup-signing` est là, et sa moitié publique (`herdr-setup-signing.pub` à côté,
ou la clé chargée dans ssh-agent) fait partie de celles que le setup reconnaît. La clé privée n'est jamais lue : elle
peut donc avoir une phrase de passe. Toutes les autres copies les reçoivent avec les mises à jour du setup. La fenêtre a donc deux vues :

- **Vue installation** (chaque copie installée) : une seule colonne consacrée à Volchan's Herd, qui se lit comme une
  note de version : le saut de version, ce qui change, les mods proposés, et les fichiers modifiés localement (mods
  externes compris), gardés et fusionnés à chaque mise à jour, avec un agent pour les lignes modifiées des deux côtés.
- **Vue publieur** (l'ordinateur qui détient la clé de signature) : la liste des mods externes et le détail du mod
  sélectionné, avec une pastille **Publieur** et la version publiée à côté du titre.

![La vue installation : une nouvelle version du setup avec ses notes, un mod proposé et les fichiers modifiés ici](images/mod-updates-setup.png)

## Où la trouver

- **Bouton du rail** : **Mises à jour** (icône de flèches circulaires), en bas du rail. Quand quelque chose attend,
  l'icône prend la couleur d'accent et affiche un **badge numérique** : le nombre de mods externes ayant une mise à jour (sur l'ordinateur qui publie le setup), plus
  un si une nouvelle version du setup ou de nouveaux mods optionnels sont sortis.
- **Notification** : quand une nouvelle version du setup est publiée, une notification **Mise à jour de
  Volchan's Herd** / « Version {latest} disponible (installée : {current}) » apparaît pendant 15 secondes. **Ouvrir** ouvre cette
  fenêtre.

![Le bouton Mises à jour avec son badge, et la notification de mise à jour](images/mod-updates-rail-badge.png)

Elle s'ouvre comme une fenêtre au-dessus de l'application assombrie, sur 80 % de la largeur et 85 % de la
hauteur de la fenêtre de l'application : elle grandit avec elle (depuis le bouton du rail aussi). Elle s'ouvre
aussitôt sur le dernier état affiché, grisé comme dernier état connu pendant qu'elle revérifie : jamais de fenêtre
vide. **Échap**, le bouton **x** ou un clic sur la zone assombrie la ferme.

## Prérequis

- Le setup installé avec son installeur (un clone du dépôt du setup), Python 3.9 ou plus récent et git.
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

### En-tête

- Le titre **Mises à jour** (avec la pastille **Publieur** et son icône de clé sur l'ordinateur qui publie ; infobulle :
  « Cet ordinateur signe Volchan's Herd : il publie le setup, il ne le met pas à jour ») et une phrase colorée selon
  l'état, par exemple **Tout est à jour**, **La version 2026.12.21.1 est disponible**, **1 conflit à fusionner avant la
  mise à jour**, **3 mises à jour disponibles, 1 vérification impossible**, **1 conflit, 2 mises à jour prêtes**,
  **Claude Code résout kanban**, **Setup appliqué, déjà actif**, **La vérification a échoué**.
- À droite : « vérification… » (ou « 3 sur 9 » dans la vue publieur) pendant la vérification, puis « vérifié à
  l'instant » ou « vérifié il y a 5 min ».
- **Vérifier à nouveau** (flèches circulaires) relance les vérifications. **x** ferme.

### Vue installation

Une colonne centrée, de haut en bas : d'abord ce qui demande une décision, ensuite ce qui se fait tout seul. Le bouton
principal est dans le pied de fenêtre.

- **Volchan's Herd**, avec la version : « {current} → {latest} » quand une nouvelle version est sortie, « {version}, à
  jour », « {version}, installée » pendant la vérification, « {version}, appliquée » après une mise à jour, et une
  courte ligne dessous (« 2 versions, 1 mod proposé », **Vérification de la version publiée…**, « Vérifié à
  l'instant »).
- **Ce qui change** : le journal des modifications de chaque version intermédiaire, dans la langue du setup. Une note
  qui commence par un domaine (« Docker : … ») affiche ce domaine comme une petite étiquette.
- **Nouveau avec cette version** / **Mods proposés** : les mods optionnels proposés, chacun avec ce qu'il fait. Ils
  s'installent, se remettent à plus tard ou se refusent dans la section Mods de la
  [fenêtre Volchan's Herd](volchan-herd.fr.md) ; une mise à jour les laisse proposés. Quand il n'y a pas de nouvelle version mais des mods
  proposés, le bouton principal est **Choisir dans Volchan's Herd**.
- **Modifications d'ici** : les fichiers du setup modifiés localement, mods externes compris, affichés même avant la
  sortie d'une nouvelle version (et pendant la vérification, d'après la dernière). Ils sont gardés et fusionnés avec la
  nouvelle version.
- Pied de fenêtre : **Mettre à jour vers {latest}** (« Sauvegarde d'abord, rien ne redémarre »), et **Ouvrir le
  catalogue**, qui ouvre la [fenêtre Volchan's Herd](volchan-herd.fr.md). Quand tout est à jour, le bouton devient
  **Fermer** et une ligne « Les N autres mods du setup sont dans le catalogue. » ouvre aussi le catalogue.
- **Mise à jour…** : « Sauvegarde, puis application. Rien ne redémarre ». **Appliqué** : « Appliqué, déjà actif, sans
  redémarrer Herdr. Sauvegarde conservée », les mods ajoutés par cette version sous **Ajouté par cette version**, et
  les fichiers modifiés ici qui ont été gardés et fusionnés.
- **La vérification a échoué** : une carte rouge **Impossible de vérifier le setup** avec l'erreur et **Vérifier à
  nouveau**. Une mise à jour en échec affiche **Échec, rien n'a été appliqué**, l'erreur et **Réessayer**.

#### Conflits locaux

Quand les fichiers modifiés ici et la nouvelle version touchent les mêmes lignes :

![Un conflit local : la carte du conflit passe en tête et Mettre à jour attend la fusion](images/mod-updates-install-conflict.png)

- Une carte ambre passe en tête : « N fichiers modifiés ici entrent en conflit avec la nouvelle version ». Rien n'a
  été modifié. Les fichiers à fusionner sont listés, et **Résoudre avec {agent}** devient l'action. **Mettre à jour**
  est désactivé (« Fusionner d'abord le fichier modifié ici »).
- L'agent travaille en arrière-plan, dans un terminal à lui (sans fenêtre), comme pour la fusion d'un mod (voir
  [Conflits](#conflits)) : une carte ambre **{agent} fusionne {fichiers}**, « En arrière-plan. Mises à jour revérifie
  d'elle-même quand {agent} a fini. », puis **Ouvrir le terminal** et **Arrêter**. Quand l'agent pose une question, une
  carte ambre **{agent} attend une réponse** : sa question attend dans son terminal.
  **Mettre à jour** attend (« {agent} travaille »).
- Une fois fini, l'agent écrit son résumé dans `~/.config/herdr-app/.merge/_setup.summary.md` et ferme lui-même sa
  session ; Mises à jour revérifie une fois. Quand il ne reste plus aucun marqueur de conflit : une carte verte
  **Fusion prête**, le résumé de l'agent sous **Résumé de l'agent**, et **Mettre à jour vers {latest}** redevient le
  bouton principal (« Reprend la fusion »). S'il reste un fichier en conflit, la carte ambre revient.

### Vue publieur

![La vue publieur : les mods à traiter d'abord, puis tous les mods à jour](images/mod-updates-review.png)

Deux colonnes : la liste à gauche, le détail du mod sélectionné à droite. **↑** et **↓** déplacent la sélection.

La liste est groupée selon ce dont le mod a besoin :

- **À traiter (N)** : mises à jour à relire, conflits, mods en cours de vérification ou de mise à jour.
- **Contrôle échoué (N)** : origines qui n'ont pas répondu ; le dernier état connu est conservé.
- **Fait (N)** : mods mis à jour pendant cette session.
- **À jour (N)** : tous les mods à jour, toujours listés.

Chaque ligne montre une marque d'état, le nom, une courte ligne et parfois une pastille :

- pastille **vérification…** : la ligne est grisée et montre le dernier état connu jusqu'à la réponse de l'origine ;
- à jour : une marque verte, « Identique à l'origine » ou « N modifications du setup » ;
- mise à jour disponible : « N commits, N fichiers », avec une pastille **À relire** (ambre) qui devient **Relu**
  (vert) une fois son code consulté ;
- **Recherche de conflits…**, puis **Conflit sur {fichiers}**, et **{agent} résout {fichiers}** pendant qu'un agent
  le fusionne ;
- **En file**, **En cours**, **Appliqué, déjà actif**, **Échec, rien n'a été appliqué**, **Vérification
  impossible**.

Le premier mod à traiter est sélectionné à l'ouverture de la fenêtre.

### Relire un mod externe

Sélectionner un mod qui a une mise à jour.

![Le code entrant d'un mod, affiché et marqué Relu](images/mod-updates-diff.png)

- Le sous-titre résume : « N fichiers changés à l'origine, N modifications du setup conservées, N touchés des deux
  côtés », avec le bouton **Mettre à jour**.
- La ligne d'origine : dépôt · chemin, et « copié depuis {commit} » (le commit dont vient la copie installée ;
  l'adresse complète en infobulle).
- **Ce qui change (N commits)** et **Fichiers** côte à côte : jusqu'à 6 commits (hash court, sujet, date), puis « et N
  autres » ; jusqu'à 12 fichiers, chacun étiqueté **nouveau**, **fusionné**, **identique**, **retiré** ou **conflit**.
- **Code d'origine qui sera fusionné** : le diff entrant en couleur (jusqu'à 400 lignes), en entier : le panneau
  défile pour tout lire. Une fois affiché, une marque en forme d'œil indique **Relu** et la pastille de la ligne
  devient verte.
- **Mettre à jour** est désactivé tant que le code n'a pas été affiché (infobulle **Le code d'origine doit s'afficher
  d'abord**). Il sauvegarde le mod et fusionne le commit d'origine dont le code a été affiché avec les modifications du
  setup, même si l'origine a reçu d'autres commits depuis (ils arrivent comme une nouvelle mise à jour, à relire à son
  tour) ; le mod se recharge ensuite tout seul. Les fins de ligne ne comptent pas (une copie Windows en CRLF fusionne
  comme le LF de l'origine) ; un fichier binaire (image, icône) changé des deux côtés est un conflit : la copie du
  setup est gardée jusqu'à ce que quelqu'un choisisse. Puis : « N fichiers mis à jour. Appliqué, déjà actif, sans redémarrer Herdr », avec le chemin de la
  sauvegarde.
- Un mod à jour (ou en cours de vérification, ou dont la vérification a échoué) affiche **Origine** et **Modifications
  du setup** (« N fichiers modifiés par le setup, gardés à chaque mise à jour », ou **Aucune : le mod est identique à
  l'origine**) ; un mod dont l'origine n'a pas changé indique **À jour : l'origine n'a rien changé depuis la dernière
  mise à jour**.

### Conflits

Quand l'origine et les modifications du setup ont touché les mêmes lignes d'un mod :

![Un conflit, avec le bouton Fusionner kanban avec Claude Code](images/mod-updates-conflict.png)

- État ambre **Conflit sur {fichiers}. Rien ne sera appliqué pour ce mod**. Les autres mods peuvent toujours être mis
  à jour.
- **Fusionner {mod} avec {agent}** (l'agent principal) : l'agent travaille en arrière-plan, dans un terminal à lui
  (sans fenêtre), sur l'ordinateur où tourne Herdr (jamais la machine du space à l'écran), dans le dossier du setup.
  Il ne reçoit que ce mod : son nom, les fichiers en conflit, son origine (dépôt et chemin), le commit copié et le
  nouveau, les commits amont (sujet et hash), et la **note de fusion** du mod (plus bas). Claude Code et Codex
  reçoivent cette consigne en premier argument ; un autre agent la reçoit tapée dès qu'il est prêt.
- L'agent ne fait que la fusion : aucune autre correction, aucun push. Ce qu'il repère d'autre va dans son résumé
  sous **Repéré, non traité**, à demander à part.

![Un mod fusionné par Claude Code en arrière-plan, sa question en attente dans son terminal](images/mod-updates-agent.png)

- Pendant qu'il travaille, la ligne indique **{agent} résout {fichiers}**, l'en-tête **{agent} résout {mod}**, et
  le détail du mod affiche « {agent} fusionne en arrière-plan. Mises à jour revérifie quand il a fini. »
  au-dessus d'une carte **{agent} travaille dans son terminal** (**{agent} démarre…** au début). Quand l'agent pose
  une question, la carte passe en ambre : **{agent} attend une réponse** (**{agent} demande une autorisation** quand il
  attend une autorisation), « Sa question attend dans son terminal. »
- **Ouvrir le terminal** ferme Mises à jour et affiche le terminal de l'agent par-dessus l'onglet courant. **Arrêter**
  arrête l'agent.
- Une fois fini, l'agent écrit son résumé dans `~/.config/herdr-app/.merge/<mod>.summary.md` et ferme lui-même sa
  session. Mises à jour revérifie une fois, et le détail du mod affiche le résumé sous **Résumé de l'agent**.

![Après la fusion : le mod est à jour et son détail affiche le résumé de l'agent](images/mod-updates-summary.png)

- La flèche à côté du bouton ouvre **Résoudre avec un autre agent** avec les autres agents choisis. Si l'agent ne peut
  pas démarrer, une notification dit pourquoi.
- Aucun agent installé : le bouton est désactivé (**Aucun agent de code installé : la fusion se fait à la main**).
- Après une mise à jour en échec, les fichiers sont mis de côté dans `~/.config/herdr-app/.merge/<mod>`.

#### Notes de fusion

Chaque mod externe a une courte note dans `~/.config/herdr-app/merge-notes/<mod>.md` (`layout-islands.md` pour le
layout islands) : ce que le setup y a changé et pourquoi (textes en français et en anglais, corrections de thème et
de verre, icônes, changements de comportement), et ce qu'il ne faut jamais reprendre tel quel de l'origine. L'agent la
reçoit avec le conflit pour garder ces changements, et la met à jour à la fin quand la fusion a changé ce que fait le
correctif du setup (il en écrit une quand un mod n'en a pas). Les notes restent sur les ordinateurs qui publient : elles
ne font pas partie du setup publié.

### Tout mettre à jour

Dans la vue publieur, le bouton principal du pied de fenêtre **Tout mettre à jour (N)** met à jour chaque mod relu sans
conflit, l'un après l'autre. Les lignes passent de **En file** à **En cours** puis à **Appliqué, déjà actif**.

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
mod-updates-setup.png: install view, whole window (1200x799, app 1500x940), English: Volchan's Herd 2026.12.20.22 -> 2026.12.21.1, "2 versions, 1 mod offered", What changes with notes for two versions (area labels), New with this version: port-forward listed, with the note to choose in Volchan's Herd's Mods section, Changes made here listing one file; footer "Backup first, nothing restarts", Open the catalogue, Update to 2026.12.21.1.
mod-updates-install-conflict.png: install view with a local conflict: header "1 conflict to merge before updating", "1 file to merge first", the amber conflict card first (file, Resolve with Claude Code), What changes below; footer "Merge the file changed here first" and Update to ... disabled.
mod-updates-review.png: publisher view, whole window: Publisher chip, "1 conflict, 1 update ready", list To handle (2): kanban (conflict in main.js), notes (Reviewed), Up to date (9) with every mod listed; notes selected: origin line acme-tools/herdr-notes, commits | files side by side, the diff marked Reviewed; footer "kanban is set aside, the rest can go ahead", "Update all (1)".
mod-updates-diff.png: the detail pane of notes (publisher view): subtitle "3 files changed at the origin, 2 setup changes kept, 1 touched on both sides", Update, origin line, What changes (3 commits) | Files icons/pin.svg new / main.js merged / search.js new, the coloured diff with the Reviewed eye mark.
mod-updates-conflict.png: the detail pane of kanban in conflict: amber "Conflict in main.js. Nothing will be applied for this mod", the explanation (Claude Code merges in the background, in a terminal of its own), Merge kanban with Claude Code (one agent chosen, no menu arrow), origin line, What changes (2 commits) | Files main.js conflict / move.js new, the start of the Origin code block.
mod-updates-agent.png: publisher view, whole window: header "Claude Code is resolving kanban, 1 update ready", row kanban "Claude Code is resolving main.js"; kanban pane "Claude Code is merging in the background...", the amber card "Claude Code is waiting for an answer" / "Its question waits in its terminal.", Open the terminal / Stop. The asking state is set on the view (shots.json).
mod-updates-summary.png: the detail pane of kanban after the merge: up to date, Origin (copied from the new head), Setup changes, Agent's summary from .merge/kanban.summary.md with a "Noticed, not done" list.
mod-updates-rail-badge.png: two crops side by side: the rail foot with the Updates icon and a number badge, and the "Volchan's Herd update" notification with its Open button.
-->
