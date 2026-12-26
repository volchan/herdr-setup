# Mises à jour des mods

[English](mod-updates.md)

La fenêtre Mises à jour des mods garde à jour les mods externes qu'utilise le setup, sur l'ordinateur qui publie le
setup. Elle liste chaque mod externe suivi par le setup avec ce qui a changé à son origine, permet de relire le code
entrant avant sa fusion avec les modifications du setup, et confie les conflits à un agent de code. Chaque mise à jour
est appliquée sans redémarrer Herdr, après une sauvegarde.

L'ordinateur qui publie est reconnu à la clé qui signe ses versions : la clé privée `~/.ssh/herdr-setup-signing` est
là, et sa moitié publique (`herdr-setup-signing.pub` à côté, ou la clé chargée dans ssh-agent) fait partie de celles
que le setup reconnaît. La clé privée n'est jamais lue : elle peut donc avoir une phrase de passe. Toutes les autres
copies reçoivent les mods externes avec les mises à jour du setup, dans Volchan's Herd ›
[Mises à jour](volchan-herd.fr.md#mises-à-jour) : là, ouvrir Mises à jour des mods (depuis la palette ou une ancienne
notification) mène directement à cette section.

## Où la trouver

- **Bouton du rail** : **Mises à jour des mods** (icône de flèches circulaires), en bas du rail, seulement sur
  l'ordinateur qui publie. Quand des mods externes ont une mise à jour, l'icône prend la couleur d'accent et affiche un
  **badge numérique** avec leur nombre.

Elle s'ouvre comme une fenêtre au-dessus de l'application assombrie, sur 80 % de la largeur et 85 % de la
hauteur de la fenêtre de l'application : elle grandit avec elle (depuis le bouton du rail aussi). Elle s'ouvre
aussitôt sur le dernier état affiché, grisé comme dernier état connu pendant qu'elle revérifie : jamais de fenêtre
vide. **Échap**, le bouton **x** ou un clic sur la zone assombrie la ferme.

## Prérequis

- Le setup installé avec son installeur (un clone du dépôt du setup), Python 3.9 ou plus récent et git.
- La clé de signature du setup (voir plus haut).
- Une connexion réseau : les dépôts d'origine des mods externes sont récupérés sur GitHub. Ils sont publics : aucun
  compte GitHub n'est nécessaire.
- Résoudre un conflit avec un agent demande l'un des agents de code choisis dans la
  [fenêtre Volchan's Herd](volchan-herd.fr.md).
- macOS, Linux ou Windows.

## Fonctionnalités

### Comment le setup cherche les mises à jour

- **Mods externes** : vérifiés à l'ouverture de cette fenêtre (et avec **Vérifier à nouveau**). Chaque mod est
  vérifié séparément : une origine qui ne répond pas ne bloque pas les autres.
- **Version du setup** : vérifiée par chaque copie installée, affichée dans Volchan's Herd ›
  [Mises à jour](volchan-herd.fr.md#mises-à-jour).

### En-tête

- Le titre **Mises à jour des mods** avec la pastille **Publieur** et son icône de clé (infobulle : « Cette machine
  signe Volchan's Herd : elle publie le setup, elle ne le met pas à jour ») et une phrase colorée selon l'état, par
  exemple **Tout est à jour**, **3 mises à jour disponibles, 1 vérification impossible**, **1 conflit, 2 mises à jour
  prêtes**, **Claude Code résout kanban**, **La vérification a échoué**.
- À droite : « 3 sur 9 » pendant la vérification, puis « vérifié à l'instant » ou « vérifié il y a 5 min ».
- **Vérifier à nouveau** (flèches circulaires) relance les vérifications. **x** ferme.

### Liste des mods

![La liste des mods : les mods à traiter d'abord, puis tous les mods à jour](images/mod-updates-review.png)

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
  (sans fenêtre), sur l'ordinateur où tourne Herdr (jamais la machine de l'espace à l'écran), dans le dossier du setup.
  Il ne reçoit que ce mod : son nom, les fichiers en conflit, son origine (dépôt et chemin), le commit copié et le
  nouveau, les commits amont (sujet et hash), et la **note de fusion** du mod (plus bas). Claude Code et Codex
  reçoivent cette consigne en premier argument ; un autre agent la reçoit tapée dès qu'il est prêt.
- L'agent ne fait que la fusion : aucune autre correction, aucun push. Ce qu'il repère d'autre va dans son résumé
  sous **Repéré, non traité**, à demander à part.

![Un mod fusionné par Claude Code en arrière-plan, sa question en attente dans son terminal](images/mod-updates-agent.png)

- Pendant qu'il travaille, la ligne indique **{agent} résout {fichiers}**, l'en-tête **{agent} résout {mod}**, et
  le détail du mod affiche « {agent} fusionne en arrière-plan. Mises à jour des mods revérifie quand il a fini. »
  au-dessus d'une carte **{agent} travaille dans son terminal** (**{agent} démarre…** au début). Quand l'agent pose
  une question, la carte passe en ambre : **{agent} attend une réponse** (**{agent} demande une autorisation** quand il
  attend une autorisation), « Sa question attend dans son terminal. »
- **Ouvrir le terminal** ferme Mises à jour des mods et affiche le terminal de l'agent par-dessus l'onglet courant. **Arrêter**
  arrête l'agent.
- Une fois fini, l'agent écrit son résumé dans `~/.config/herdr-app/.merge/<mod>.summary.md` et ferme lui-même sa
  session. Mises à jour des mods revérifie une fois, et le détail du mod affiche le résumé sous **Résumé de l'agent**.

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

Le bouton principal du pied de fenêtre **Tout mettre à jour (N)** met à jour chaque mod relu sans
conflit, l'un après l'autre. Les lignes passent de **En file** à **En cours** puis à **Appliqué, déjà actif**.

- Désactivé pendant qu'une opération tourne (**Une mise à jour est en cours**) ou quand aucun mod n'a été relu
  (**Relire le code d'un mod pour pouvoir le mettre à jour**).
- La ligne du pied de fenêtre dit ce qui reste : « {mods} attend d'être relu », « {mods} est mis de côté, le reste
  peut partir », **Tout est relu**.
- Quand il n'y a rien à faire, le bouton devient simplement **Fermer**.

## Réglages

Aucun dans la fenêtre. Les vérifications du setup lui-même existent en ligne de commande :
`python3 setup/configure.py --check`, puis `--update` (voir le [README](../README.fr.md#mises-à-jour)).

## Dépannage

- **« L'origine de ce mod ne répond pas »** (carte rouge, **Vérification impossible**) : « {repo} n'a pas répondu »
  en 30 secondes. Le dernier état connu est conservé et les autres mods ne sont pas touchés. Cliquer sur **Réessayer**
  dans un moment. Le message de git est sous **Détail technique** sur la carte ; il peut être en français, quelle que soit
  la langue du setup.
- **Tout mettre à jour reste désactivé** : ouvrir chaque mod marqué **À relire** pour que son code s'affiche une fois.
- **« Conflit sur … »** et aucun agent : installer l'un des agents pris en charge, le choisir dans la
  [fenêtre Volchan's Herd](volchan-herd.fr.md), puis revenir ; ou fusionner les fichiers à la main.
- **Le badge compte des mods mais la liste dit à jour** : le badge est actualisé après une vérification. Ouvrir la
  fenêtre et laisser la vérification se terminer.
- **« Impossible de lire l'état des mods »** : la liste des mods externes du setup (`upstream.json`) est absente ou
  corrompue. Relancer l'installeur depuis le clone.

<!-- IMAGES:
mod-updates-review.png: publisher view, whole window: Publisher chip, "1 conflict, 1 update ready", list To handle (2): kanban (conflict in main.js), notes (Reviewed), Up to date (9) with every mod listed; notes selected: origin line acme-tools/herdr-notes, commits | files side by side, the diff marked Reviewed; footer "kanban is set aside, the rest can go ahead", "Update all (1)".
mod-updates-diff.png: the detail pane of notes (publisher view): subtitle "3 files changed at the origin, 2 setup changes kept, 1 touched on both sides", Update, origin line, What changes (3 commits) | Files icons/pin.svg new / main.js merged / search.js new, the coloured diff with the Reviewed eye mark.
mod-updates-conflict.png: the detail pane of kanban in conflict: amber "Conflict in main.js. Nothing will be applied for this mod", the explanation (Claude Code merges in the background, in a terminal of its own), Merge kanban with Claude Code (one agent chosen, no menu arrow), origin line, What changes (2 commits) | Files main.js conflict / move.js new, the start of the Origin code block.
mod-updates-agent.png: publisher view, whole window: header "Claude Code is resolving kanban, 1 update ready", row kanban "Claude Code is resolving main.js"; kanban pane "Claude Code is merging in the background...", the amber card "Claude Code is waiting for an answer" / "Its question waits in its terminal.", Open the terminal / Stop. The asking state is set on the view (shots.json).
mod-updates-summary.png: the detail pane of kanban after the merge: up to date, Origin (copied from the new head), Setup changes, Agent's summary from .merge/kanban.summary.md with a "Noticed, not done" list.
-->
