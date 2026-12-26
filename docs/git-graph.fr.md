# Graphe git

[English](git-graph.md)

Graphe git montre l'historique du dépôt courant sous forme de graphe : voies colorées, branches, tags et dépôts
distants, détails des commits avec leurs diffs, et menus du clic droit pour les actions git courantes (checkout,
branch, merge, rebase, push, tag…), chacune avec une confirmation. Quand le dossier n'est pas un dépôt mais en contient
plusieurs, il les liste tous (Manygit) avec leur état.

![L'onglet Git sur un dépôt, avec branches, tags, dépôts distants et modifications non commitées](images/git-graph-graph.png)

## Où le trouver

- L'onglet **Git** de l'**îlot Fichiers**, en haut de la colonne de gauche (voir
  [Islands](islands.fr.md#îlot-fichiers)).
- Mod optionnel : l'installer depuis la [fenêtre Volchan's Herd](volchan-herd.fr.md) (**Graphe git**) s'il a été
  ignoré.

Il suit le terminal actif : son dossier et sa machine (espaces distants compris).

## Prérequis

- git sur la machine de l'espace.
- Manygit utilise `sh` et `find` (sous Windows, ceux de Git for Windows).
- macOS, Linux ou Windows.

## Origine et modifications du setup

Graphe git vient de [github.com/rabeeh-ta/herdr-git-graph](https://github.com/rabeeh-ta/herdr-git-graph). L'installeur
le télécharge à un commit enregistré et applique les modifications du setup :

- il ne fait aucun travail tant que son onglet est masqué (Fichiers ou Modifications affiché) ou que la fenêtre Herdr
  est masquée, et se remet à jour dès qu'il est de nouveau affiché : moins de processus git en arrière-plan ;
- Manygit fonctionne sous Windows ;
- il prend l'aspect islands (titre en gras, pas de cadre propre à l'intérieur de l'îlot) ;
- ses textes suivent la langue du setup (français ou anglais).

## Fonctionnalités

### En-tête et barre d'outils

- **Git**, et la branche courante dans une pastille d'accent (ou « détaché sur 1a2b3c4d »).
- **Fetch** (quand le dépôt a des remotes, infobulle **Fetch depuis le dépôt distant**, **Fetch en cours…** pendant l'opération) et
  **Actualiser** (**Actualiser les données du dépôt**).
- **Mettre à jour Graph** avec un point d'accent quand une version plus récente du mod est sortie (voir
  [Fenêtre de mise à jour](#fenêtre-de-mise-à-jour)).
- **Toutes les branches** / **Actuelle** : afficher toutes les branches, ou seulement l'historique de la branche courante.
- **Distantes** : afficher les branches distantes.

### Le graphe

- Colonnes **Graphe**, **Description**, **Date**, et, quand le panneau est assez large, **Auteur** et **Commit**. Faire
  glisser le bord d'une colonne pour la redimensionner ; double-clic pour la réinitialiser.
- Des voies colorées, un point par commit (le commit courant est un anneau). Étiquettes sur les commits : branches
  (celle qui est extraite est pleine, avec une coche), une branche et sa branche distante ensemble (`main | origin`), branches
  distantes seules (icône de nuage), tags (ambre), HEAD quand il est détaché. Les commits de fusion sont estompés.
- Quand il y a des modifications non commitées, une première ligne **Modifications non commitées (N)** reliée à HEAD par un
  trait en pointillés.
- 300 commits à la fois ; **Charger 300 commits de plus** en bas (aussi en arrivant au bout du défilement).
- Les dates sont relatives (« 5 min », « 3 h », « 2 j », « 4 mars », « mars 2024 »).

### Détails et diffs

![Détails d'un commit et un diff](images/git-graph-details.png)

Cliquer sur un commit : une bande de détails s'ouvre sous le graphe (faire glisser son bord supérieur pour la
redimensionner ; double-clic pour réinitialiser).

- **Commit 1a2b3c4d** (ou **Modifications non commitées**, avec **Ouvrir Changes**, qui bascule sur l'[onglet
  Modifications](islands.fr.md#onglet-modifications)), et **×** pour fermer.
- Sujet, commit, parents, auteur, date, committer, le message complet.
- « N fichiers +add −del » et une ligne par fichier avec sa lettre d'état et ses compteurs de lignes.
- Cliquer sur un fichier pour voir son diff (**‹ Fichiers** pour revenir) : numéros de ligne, lignes ajoutées et retirées
  en couleur.

### Menus du clic droit

![Le menu d'une étiquette de branche, et la boîte de dialogue Créer une branche ouverte depuis un commit](images/git-graph-menu.png)

Les menus s'ouvrent au pointeur ; utiliser la souris ou **↑** / **↓**, **Entrée**, **Échap**.

- **Sur un commit** : **Ajouter un tag…**, **Créer une branche…**, **Checkout…**, **Cherry-pick…**, **Revert…**,
  **Fusionner dans {courante}…**, **Rebase de {courante} sur ce commit…**, **Reset de {courante} sur ce commit…**,
  **Copier le hash du commit**, **Copier le titre du commit**, **Copier le message complet du commit**.
- **Sur une étiquette de branche** : **Checkout de la branche**, **Renommer la branche…**, **Supprimer la branche…**,
  **Fusionner dans {courante}…**, **Rebase de {courante} sur cette branche…**, **Push de la branche…**,
  **Copier le nom de la branche**.
- **Sur une branche distante** : checkout (une branche locale qui la suit), **Fusionner dans {courante}…**,
  **Supprimer la branche distante…**, **Copier le nom de la branche**.
- **Sur un tag** : **Supprimer le tag…**, **Push du tag…**, **Copier le nom du tag**.
- **Sur la ligne des modifications non commitées** : **Commit…**, **Stash des modifications non commitées…**,
  **Reset des modifications non commitées…**, **Afficher dans le panneau Changes**.

Un **double-clic** sur une étiquette de branche l'extrait (checkout).

### Boîtes de confirmation

Chaque action qui modifie le dépôt ouvre d'abord une petite boîte de dialogue, avec ce qui va se passer, ses options, **Annuler** et
le bouton d'action (**Entrée** confirme, **Échap** annule). Parmi les options : extraire la nouvelle branche, un message
de tag annoté, suppression forcée, créer un commit de fusion même quand une avance rapide (fast-forward) est possible, reset **Soft** /
**Mixed** / **Hard** (Hard en rouge), le dépôt distant vers lequel pousser et **Définir comme upstream**, indexer toutes les modifications
avant de commiter, inclure les fichiers non suivis dans un stash. Les noms de branche sont vérifiés (vide, ou commençant par « - »,
ou avec des espaces : refusé).

Si la branche ou HEAD a changé pendant que la boîte de dialogue était ouverte, l'action s'arrête : « La branche ou le HEAD du dépôt a
changé. Fermer cette action, actualiser le graphe et la revoir. »

### Notifications

Succès : « Checkout de feature/x terminé », « Branche x créée », « Tag v1.2.0 ajouté sur 1a2b3c4d », « Fusion
terminée : la branche x », « Push de x vers origin terminé », « Commit terminé », « Pull de origin/main terminé »,
« Modifications non commitées mises dans le stash », « Fetch terminé », « Copié ».
Échec : **Action impossible** avec les dernières lignes du message de git, ou « Git n'a pas pu s'exécuter ».

### Manygit

![Manygit : la liste des dépôts, et sa fenêtre de réglages](images/git-graph-manygit.png)

Quand le dossier actif n'est pas un dépôt mais contient des dépôts (jusqu'à 3 niveaux de profondeur par défaut),
l'onglet devient **Manygit** :

- « N dépôts » et **Tout fetch** (**Fetch de tous les dépôts**, « Fetch 3/8… ») ; à la fin « 8 dépôts récupérés » ou
  « Dépôts récupérés : 6 sur 8 » (ceux qui ont échoué affichent l'erreur de git sur leur ligne).
- Les dépôts sont groupés par sous-dossier. Chaque ligne : le nom, un point et le nombre de fichiers non commités, ↑
  à pousser, ↓ à récupérer, un état (« sans dépôt distant », « non envoyée », « upstream supprimé », « échec du fetch »), le tag le
  plus récent (facultatif) et la branche. Les lignes se mettent à jour en direct.
- Cliquer sur une ligne ouvre son graphe ; **‹ Manygit** (**Retour aux dépôts**) revient en arrière ; la pastille du
  dépôt (**Changer de dépôt**) ouvre une liste pour passer à un autre.
- Clic droit sur une ligne : lancer un agent ou un terminal dans un nouvel onglet à cet endroit, **Pull…** /
  **Push…** / **Push et définir l'upstream…** / **Fetch**, **Commit…** / **Stash…** / **Reset…** quand il y a des
  modifications, **Ouvrir sur github.com**, **Copier le chemin**, **Copier le nom de la branche**.
- L'engrenage (**Réglages du graphe**) : **Profondeur de recherche** (1 à 5, 3 par défaut) et **Afficher les tags**.

Le dossier personnel et la racine du système ne sont pas parcourus (trop gros).

### Fenêtre de mise à jour

Quand une version plus récente du mod est sortie (vérifiée au plus une fois par jour sur GitHub), **Mettre à jour Graph**
ouvre une fenêtre : « Git Graph v{new} est disponible », la version installée, une consigne à donner à un agent
(en anglais), **Nouveautés**, et **Ne plus vérifier**, **Plus tard**, **Page de la version**, **Copier le prompt**. Dans le setup, les mises à jour de ce
mod arrivent avec les [mises à jour](volchan-herd.fr.md#mises-à-jour) du setup ; l'ordinateur qui publie fusionne chaque
nouvelle version avec les modifications du setup dans [Mises à jour des mods](mod-updates.fr.md).

### États vides

- **Aucun dossier** : « Cliquer dans un terminal pour voir l'historique du dépôt où il se trouve. »
- **Pas un dépôt git** : le dossier n'est pas un dépôt et n'en contient aucun dans la profondeur de recherche.
- **Aucun commit pour l'instant** : « Le premier commit apparaîtra ici. »
- **Impossible de lire l'historique** avec l'erreur de git ; **Chargement de l'historique…**.

**Échap** revient en arrière d'un cran : ferme la liste des dépôts, puis le diff, puis les détails, puis revient à
Manygit.

## Réglages

- **Profondeur de recherche** et **Afficher les tags** : l'engrenage dans Manygit.
- Les largeurs de colonnes et la hauteur des détails sont mémorisées.

## Dépannage

- **« Pas un dépôt git »** : activer un terminal situé dans un dépôt, ou augmenter **Profondeur de recherche** dans les
  réglages de Manygit.
- **Le graphe n'a pas l'air à jour** : il s'actualise quand le dépôt change et quand l'onglet est affiché ; utiliser
  **Actualiser** pour forcer, **Fetch** pour récupérer les changements distants.
- **« Action impossible »** : lire le message de git dans la notification (conflits de fusion non résolus,
  modifications non commitées, push refusé).
- **Mettre à jour Graph indique qu'une nouvelle version est sortie** : attendre la prochaine
  [mise à jour](volchan-herd.fr.md#mises-à-jour) du setup, qui l'apporte en gardant les modifications du setup (sur
  l'ordinateur qui publie : la relire dans [Mises à jour des mods](mod-updates.fr.md)).

<!-- IMAGES:
git-graph-graph.png: the Git tab, wide, on a demo repo: branches with a merge, a tag, main | origin label, the uncommitted row on top, Author and Commit columns visible, fictive authors.
git-graph-details.png: a commit selected with the details strip, then a file's diff in the strip.
git-graph-menu.png: two crops side by side: the right-click menu on a branch label, and the Create branch dialog (opened from a commit's action) with "Check out the new branch" checked.
git-graph-manygit.png: two crops side by side: Manygit with a few repositories in groups (some with changes, ahead, behind, "no remote", "upstream gone", tags shown), and the settings popup with Scan depth and Show tags.
-->
