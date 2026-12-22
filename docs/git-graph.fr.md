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

Il suit le terminal actif : son dossier et sa machine (spaces distants compris).

## Prérequis

- git sur la machine du space.
- Manygit utilise `sh` et `find` (sous Windows, ceux de Git for Windows).
- macOS, Linux ou Windows.

## Origine et modifications du setup

Graphe git vient de [github.com/rabeeh-ta/herdr-git-graph](https://github.com/rabeeh-ta/herdr-git-graph). L'installeur
le télécharge à un commit enregistré et applique les modifications du setup :

- il ne fait aucun travail tant que son onglet est masqué (Fichiers ou Modifications affiché) ou que la fenêtre Herdr
  est masquée, et se remet à jour dès qu'il est de nouveau affiché : moins de processus git en arrière-plan ;
- Manygit fonctionne sous Windows ;
- il prend l'aspect islands (titre en gras, pas de cadre propre à l'intérieur de l'îlot).

Ses libellés sont en anglais dans les deux langues.

## Fonctionnalités

### En-tête et barre d'outils

- **Git**, et la branche courante dans une pastille d'accent (ou « detached at 1a2b3c4d »).
- **Fetch** (quand le dépôt a des remotes, infobulle **Fetch from remote**, **Fetching…** pendant l'opération) et
  **Refresh** (**Refresh repository data**).
- **Update Graph** avec un point d'accent quand une version plus récente du mod est sortie (voir
  [Fenêtre de mise à jour](#fenêtre-de-mise-à-jour)).
- **All branches** / **Current** : afficher toutes les branches, ou seulement l'historique de la branche courante.
- **Remotes** : afficher les branches distantes.

### Le graphe

- Colonnes **Graph**, **Description**, **Date**, et, quand le panneau est assez large, **Author** et **Commit**. Faire
  glisser le bord d'une colonne pour la redimensionner ; double-clic pour la réinitialiser.
- Des voies colorées, un point par commit (le commit courant est un anneau). Étiquettes sur les commits : branches
  (celle qui est extraite est pleine, avec une coche), une branche et sa branche distante ensemble (`main | origin`), branches
  distantes seules (icône de nuage), tags (ambre), HEAD quand il est détaché. Les commits de fusion sont estompés.
- Quand il y a des modifications non commitées, une première ligne **Uncommitted changes (N)** reliée à HEAD par un
  trait en pointillés.
- 300 commits à la fois ; **Load 300 more commits** en bas (aussi en arrivant au bout du défilement).
- Les dates sont relatives (« 5m », « 3h », « 2d », « Mar 4 », « Mar 2024 »).

### Détails et diffs

![Détails d'un commit et un diff](images/git-graph-details.png)

Cliquer sur un commit : une bande de détails s'ouvre sous le graphe (faire glisser son bord supérieur pour la
redimensionner ; double-clic pour réinitialiser).

- **Commit 1a2b3c4d** (ou **Uncommitted changes**, avec **Open Changes**, qui bascule sur l'[onglet
  Modifications](islands.fr.md#onglet-modifications)), et **×** pour fermer.
- Sujet, commit, parents, auteur, date, committer, le message complet.
- « N files +add −del » et une ligne par fichier avec sa lettre d'état et ses compteurs de lignes.
- Cliquer sur un fichier pour voir son diff (**← Files** pour revenir) : numéros de ligne, lignes ajoutées et retirées
  en couleur.

### Menus du clic droit

![Le menu d'une étiquette de branche, et la boîte de dialogue Create branch ouverte depuis un commit](images/git-graph-menu.png)

Les menus s'ouvrent au pointeur ; utiliser la souris ou **↑** / **↓**, **Entrée**, **Échap**.

- **Sur un commit** : **Add tag…**, **Create branch…**, **Checkout…**, **Cherry pick…**, **Revert…**,
  **Merge into {current}…**, **Rebase {current} on this commit…**, **Reset {current} to this commit…**,
  **Copy commit hash**, **Copy commit subject**, **Copy full commit message**.
- **Sur une étiquette de branche** : **Checkout branch**, **Rename branch…**, **Delete branch…**,
  **Merge into {current}…**, **Rebase {current} on this branch…**, **Push branch…**, **Copy branch name**.
- **Sur une branche distante** : checkout (une branche locale qui la suit), **Merge into {current}…**,
  **Delete remote branch…**, **Copy branch name**.
- **Sur un tag** : **Delete tag…**, **Push tag…**, **Copy tag name**.
- **Sur la ligne des modifications non commitées** : **Commit…**, **Stash uncommitted changes…**,
  **Reset uncommitted changes…**, **Show in Changes panel**.

Un **double-clic** sur une étiquette de branche l'extrait (checkout).

### Boîtes de confirmation

Chaque action qui modifie le dépôt ouvre d'abord une petite boîte de dialogue, avec ce qui va se passer, ses options, **Cancel** et
le bouton d'action (**Entrée** confirme, **Échap** annule). Parmi les options : extraire la nouvelle branche, un message
de tag annoté, suppression forcée, créer un commit de fusion même quand une avance rapide (fast-forward) est possible, reset **Soft** /
**Mixed** / **Hard** (Hard en rouge), le dépôt distant vers lequel pousser et **Set as upstream**, indexer toutes les modifications
avant de commiter, inclure les fichiers non suivis dans un stash. Les noms de branche sont vérifiés (« Branch name is
empty. »).

Si la branche ou HEAD a changé pendant que la boîte de dialogue était ouverte, l'action s'arrête : « The repository's branch or
HEAD changed. Close this action, refresh the graph, and review it again. »

### Notifications

Succès : « Checked out feature/x », « Created branch x », « Tagged 1a2b3c4d as v1.2.0 », « Merged branch x », « Pushed
x to origin », « Committed », « Pulled origin/main », « Stashed uncommitted changes », « Fetched », « Copied ».
Échec : **Couldn't do that** avec les dernières lignes du message de git, ou « Git didn't run ».

### Manygit

![Manygit : la liste des dépôts, et sa fenêtre de réglages](images/git-graph-manygit.png)

Quand le dossier actif n'est pas un dépôt mais contient des dépôts (jusqu'à 3 niveaux de profondeur par défaut),
l'onglet devient **Manygit** :

- « N repos » et **Fetch all** (**Fetch all repositories**, « Fetching 3/8… ») ; à la fin « Fetched 8 repositories » ou
  « Fetched 6 of 8 repositories » (ceux qui ont échoué affichent l'erreur de git sur leur ligne).
- Les dépôts sont groupés par sous-dossier. Chaque ligne : le nom, un point et le nombre de fichiers non commités, ↑
  à pousser, ↓ à récupérer, un état (« no remote », « not pushed », « upstream gone », « fetch failed »), le tag le
  plus récent (facultatif) et la branche. Les lignes se mettent à jour en direct.
- Cliquer sur une ligne ouvre son graphe ; **‹ Manygit** (**Back to repositories**) revient en arrière ; la pastille du
  dépôt (**Switch repository**) ouvre une liste pour passer à un autre.
- Clic droit sur une ligne : lancer un agent ou un terminal dans un nouvel onglet à cet endroit, **Pull…** /
  **Push…** / **Push and set upstream…** / **Fetch**, **Commit…** / **Stash…** / **Reset…** quand il y a des
  modifications, **Open on github.com**, **Copy path**, **Copy branch name**.
- L'engrenage (**Graph settings**) : **Scan depth** (1 à 5, 3 par défaut) et **Show tags**.

Le dossier personnel et la racine du système ne sont pas parcourus (trop gros).

### Fenêtre de mise à jour

Quand une version plus récente du mod est sortie (vérifiée au plus une fois par jour sur GitHub), **Update Graph** ouvre
une fenêtre : « Git Graph v{new} is out », la version installée, une consigne à donner à un agent, **What changed**, et
**Stop checking**, **Later**, **Release page**, **Copy prompt**. Dans le setup, il vaut mieux gérer les mises à jour de
ce mod par la [fenêtre Mises à jour](mod-updates.fr.md), qui fusionne la nouvelle version avec les modifications du
setup.

### États vides

- **No folder** : « Focus a terminal to see the history of the repository it's in. »
- **Not a git repository** : le dossier n'est pas un dépôt et n'en contient aucun dans la profondeur de recherche.
- **No commits yet** : « Make the first commit and it shows up here. »
- **Can't read the history** avec l'erreur de git ; **Loading history…**.

**Échap** revient en arrière d'un cran : ferme la liste des dépôts, puis le diff, puis les détails, puis revient à
Manygit.

## Réglages

- **Scan depth** et **Show tags** : l'engrenage dans Manygit.
- Les largeurs de colonnes et la hauteur des détails sont mémorisées.

## Dépannage

- **« Not a git repository »** : activer un terminal situé dans un dépôt, ou augmenter **Scan depth** dans les
  réglages de Manygit.
- **Le graphe n'a pas l'air à jour** : il s'actualise quand le dépôt change et quand l'onglet est affiché ; utiliser
  **Refresh** pour forcer, **Fetch** pour récupérer les changements distants.
- **« Couldn't do that »** : lire le message de git dans la notification (conflits de fusion non résolus,
  modifications non commitées, push refusé).
- **Update Graph indique qu'une nouvelle version est sortie** : ouvrir [Mises à jour](mod-updates.fr.md) et y relire le
  mod, pour que les modifications du setup soient conservées.

<!-- IMAGES:
git-graph-graph.png: the Git tab, wide, on a demo repo: branches with a merge, a tag, main | origin label, the uncommitted row on top, Author and Commit columns visible, fictive authors.
git-graph-details.png: a commit selected with the details strip, then a file's diff in the strip.
git-graph-menu.png: two crops side by side: the right-click menu on a branch label, and the Create branch dialog (opened from a commit's action) with "Check out the new branch" checked.
git-graph-manygit.png: two crops side by side: Manygit with a few repositories in groups (some with changes, ahead, behind, "no remote", "upstream gone", tags shown), and the settings popup with Scan depth and Show tags.
-->
