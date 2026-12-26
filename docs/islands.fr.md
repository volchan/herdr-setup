# Islands

[English](islands.md)

Islands est l'apparence de tout le setup : chaque partie de la fenêtre Herdr est une carte arrondie (un « îlot ») qui
flotte au-dessus du fond d'écran, avec un rail étroit d'espaces à gauche, une barre du haut avec les onglets, des
panes de terminal encadrés au centre, et des colonnes latérales de panneaux. Cette page décrit la disposition et les
parties qui lui appartiennent : le rail, la barre du haut, les en-têtes de pane, l'îlot Fichiers / Modifications /
Git, les menus du clic droit, les notifications et le déplacement des blocs latéraux. Les panneaux qui remplissent
les colonnes latérales ont leurs propres pages.

![La disposition islands](images/islands-overview.png)

## Où la trouver

L'installeur passe Herdr sur la disposition islands. Elle est toujours active ; il n'y a rien à ouvrir. Pour y revenir
après en avoir essayé une autre, utiliser le sélecteur de disposition de Herdr (**Cmd+Maj+L** dans les touches du
setup).

## Prérequis

- Herdr avec le setup installé. macOS, Linux ou Windows.
- git, pour l'onglet Modifications, les entrées worktree et Nettoyer les branches… du menu d'un espace et la ligne
  git de la liste des espaces.
- La police JetBrainsMono Nerd Font, installée par l'installeur, pour le code, les chemins et les compteurs.

## Plan de la disposition

![Tout le setup, chaque bloc légendé](images/setup.png)

Les raccourcis de cette page sont ceux de macOS. Windows et Linux reçoivent les raccourcis par défaut de Herdr
(**Ctrl+Maj+…** et **Alt+…**, par exemple **Ctrl+Maj+T** pour un nouvel onglet), plus **Ctrl+Maj+R** pour Revive et
**Ctrl+Maj+A** pour les titres automatiques. L'aide de Herdr (**Ctrl+?**) les liste tous.

- **Rail** (bord gauche) : boutons de fenêtre, espaces et boutons du pied du rail.
- **Colonne latérale gauche** : [Stats machine](stats-panel.fr.md) en haut, l'**îlot Fichiers**
  ([Arborescence de fichiers](filetree.fr.md), [Modifications](#onglet-modifications),
  [Graphe git](git-graph.fr.md)), puis [Contrôles DevPod](devpod-controls.fr.md) et
  [Ports redirigés](port-forward.fr.md).
- **Centre** : la barre du haut (onglets et **Commandes**) et les panes de terminal.
- **Colonne d'infos de droite** : [Calendrier du jour](calendar-day.fr.md) en haut, puis
  [Saisie des temps](timesheet.fr.md), [Pull requests](pull-requests.fr.md) et [Projet GitHub](gh-project.fr.md)
  (masqué quand le dépôt n'a pas de projet).
- **Bas** : la [barre de session Claude Code](session-bar.fr.md).

Les mods optionnels non installés ne laissent pas de trou : leurs blocs sont retirés de la disposition. Les deux
colonnes latérales se redimensionnent en faisant glisser leur bord (de 240 à 600 pixels). Herdr retient les tailles,
les blocs masqués et l'onglet ouvert de l'îlot Fichiers.

## Rail

### Boutons de fenêtre

Sur macOS, les trois boutons colorés du système sont en haut du rail. Sous Windows et Linux, le setup dessine trois boutons
ronds au même endroit : fermer, réduire, agrandir (les symboles apparaissent au survol ; agrandir devient restaurer
quand la fenêtre est agrandie). Faire glisser le haut du rail, la bande d'onglets ou la zone autour de **Commandes** déplace la
fenêtre ; un double-clic l'agrandit.

### Espaces

![Le rail replié et le tiroir ouvert](images/islands-rail-drawer.png)

Replié (par défaut), le rail montre une tuile par espace :

- la première lettre du nom de l'espace ; l'espace affiché est teinté avec la couleur d'accent et entouré ;
- une petite marque en haut à droite quand un agent de l'espace travaille, attend une réponse ou a terminé ; un
  presse-papiers violet quand une [relecture Plannotator](reviews.fr.md) y attend (la marque rouge d'un agent bloqué
  reste prioritaire) ;
- pas d'infobulle : quand le pointeur reste sur une tuile, le tiroir s'ouvre. Quand le rail reste replié (par
  exemple avec le pointeur tout au bord de la fenêtre), une carte à côté de la tuile montre le nom de l'espace, sa
  branche ou son dossier, et l'état de son agent ;
- un clic affiche l'espace, un clic droit ouvre le [menu de l'espace](#menus-du-clic-droit) ;
- une tuile **+** en pointillés à la fin crée un espace dans le dossier personnel (infobulle **Nouvel espace**) ;
- avec des machines distantes, les tuiles sont groupées par machine sous une petite étiquette (« mac », « pc » ou
  « local » pour cette machine, le nom de la machine sinon) ; cliquer sur l'étiquette replie ou déplie les tuiles de cette
  machine.

**Tiroir** : quand le pointeur reste un instant sur le rail (une tuile d'espace ou un bouton du pied), celui-ci glisse
et s'ouvre sur la liste complète ; un passage rapide vers le bord de la fenêtre ne l'ouvre pas. Il se replie quand le
pointeur le quitte. Le tiroir montre :

- **Espaces** et un bouton **+** ;
- avec des machines distantes, un groupe par machine : **Cette machine** ou le nom de la machine, son état quand elle n'est
  pas connectée (par exemple « en veille », « injoignable »), un **+** pour y créer un espace, une marque connecté /
  hors ligne, et un chevron pour replier le groupe. Une machine connectée vide propose **Nouvel espace ici** ; une
  machine encore en chargement affiche **Chargement…** ;
- une machine reconstruite ou remplacée affiche « reconstruite · » et **Connecter** (infobulle **Cette machine a été
  reconstruite ou remplacée. Cliquer pour se connecter à la nouvelle.**), puis **Connexion…** ; une erreur s'affiche en
  rouge ;
- une ligne par espace : la tuile avec la lettre et la marque de l'agent, le nom et une seconde ligne. La seconde ligne
  est une pastille jaune avec la branche et les compteurs d'avance / de retard (par exemple « feat/wishlist ↑2 ↓1 »)
  quand la branche est inhabituelle (ni main ni master, ni le nom de l'espace) ou pas synchronisée ; sinon, un court état
  de l'agent (**agent en cours**, **agent bloqué**, **agent terminé**, **relecture en attente**), la branche ou le dossier ;
- les espaces de worktree sont listés juste sous l'espace de leur checkout principal, en retrait, avec une icône de
  branche ;
- faire glisser une ligne sur une autre ligne de la même machine réordonne les espaces (un trait d'accent montre où
  elle atterrit).

Clavier (touches du setup, macOS) : **Cmd+N** nouvel espace, **Ctrl+1…9** afficher l'espace N, **Cmd+Alt+]** /
**Cmd+Alt+[** espace suivant / précédent, **Maj+F2** renommer l'espace, **Cmd+B** masquer ou afficher le rail.

### Pied du rail

Des boutons d'icônes en bas du rail, en trois groupes séparés par un trait fin : Relectures ; Conteneurs et Revive ;
puis Volchan's Herd, Ajouter une machine et les réglages de Herdr. Quand le rail est replié, chacun a une infobulle avec
son nom ; dans le tiroir ouvert, le nom est écrit à côté de l'icône. Quand le pointeur reste sur eux, le tiroir
s'ouvre, comme sur les espaces.

| Bouton | Ouvre | Marques |
|--------|-------|---------|
| **Relectures** (presse-papiers coché ; libellé « 3 relectures en attente », ou avec une seule relecture son titre, son espace et son ancienneté) | La [liste des relectures](reviews.fr.md). Affiché seulement quand une relecture Plannotator attend. | Violet, avec un compteur ; ambre quand les seules relectures restantes appartiennent à des machines qui ne répondent plus |
| **Conteneurs** (icône d'orbite pour OrbStack, marque Docker sinon ; libellé avec le moteur et sa version, par ex. « OrbStack 2.2.5 ») | La [fenêtre Conteneurs](containers.fr.md) de la machine de l'espace affiché. Affiché seulement quand cette machine a Docker. | Point d'accent et « {moteur} {version} disponible » quand une mise à jour d'OrbStack, de Docker Desktop ou de Docker Engine est sortie |
| **Revive** | La [fenêtre Revive](revive.fr.md). Affiché seulement quand Revive est installé. | |
| **Volchan's Herd** | La [fenêtre Volchan's Herd](volchan-herd.fr.md) ; sa section Apparence contient les réglages du [fond d'écran](wallpaper.fr.md). Avec une nouvelle version du setup, elle s'ouvre sur [Mises à jour](volchan-herd.fr.md#mises-à-jour) | Une pastille numérotée quand une nouvelle version du setup est sortie ; sinon une icône d'accent et une petite marque tant que quelque chose reste : réglages à faire, mods optionnels ajoutés par une nouvelle version et pas encore affichés, dossier du setup disparu, même si la fenêtre n'a jamais été ouverte. Elle s'ouvre d'elle-même une fois, sur son accueil, au premier lancement après une première installation |
| **Mises à jour des mods** | La [fenêtre Mises à jour des mods](mod-updates.fr.md). Seulement sur l'ordinateur qui publie le setup. | Icône d'accent et badge numérique quand des mods externes ont des mises à jour |
| **Ajouter une machine** | Le dialogue de Herdr pour ajouter une machine distante via SSH | |
| **Réglages de Herdr** | Les réglages de Herdr (aussi **Cmd+,**) | Point d'accent quand une mise à jour de Herdr est prête |

![Le pied du rail dans le tiroir ouvert, avec ses marques](images/islands-rail-foot.png)

Conteneurs, Volchan's Herd et Mises à jour des mods s'ouvrent comme des boîtes de dialogue au-dessus de
l'application assombrie ; en ouvrir une ferme les autres.

## Barre du haut

### Onglets

![La barre du haut](images/islands-topbar.png)

- Le nom de l'espace affiché, puis une pastille par onglet, puis **+**.
- L'onglet actif est teinté avec la couleur d'accent et a un petit **x** pour le fermer.
- Une marque avant le nom quand l'agent de l'onglet travaille, attend une réponse ou a terminé.
- Noms d'onglets : le nom donné, sinon le nom du programme (ou « Terminal ») ; un onglet zoomé se termine par « Z ».
- **Clic** pour afficher un onglet, **double-clic** pour le renommer, **glisser** un onglet sur un autre pour les
  réordonner, **clic droit** pour le [menu de l'onglet](#menus-du-clic-droit).
- **Défiler** ou balayer sur la bande pour aller à l'onglet précédent ou suivant (un onglet par balayage).
- **Déposer des fichiers** depuis le Finder ou l'Explorateur sur la bande : jusqu'à 4 fichiers s'ouvrent dans des panes
  de [visionneuse de fichiers](file-viewer.fr.md) à côté du pane actif (les visionneuses déjà ouvertes dans cet onglet
  sont remplacées).
- Quand les onglets ne tiennent pas, les onglets inactifs se réduisent à l'icône de leur programme (le nom dans une
  infobulle) ; avec encore plus d'onglets, ceux qui entourent l'onglet actif sont affichés et ceux des bords
  s'estompent.
- **+** (infobulle **Nouvel onglet**) ouvre le menu de création de Herdr : un terminal, un agent, un nouvel espace, un
  worktree nouveau ou existant.

Clavier (macOS) : **Cmd+T** nouvel onglet, **Cmd+W** fermer l'onglet, **Ctrl+Tab** / **Ctrl+Maj+Tab** ou
**Cmd+Maj+]** / **Cmd+Maj+[** onglet suivant / précédent, **Cmd+1…9** onglet N, **F2** renommer l'onglet.

### Commandes

À l'extrémité droite de la barre du haut, une case **Commandes** affiche le raccourci (**⇧⌘P** sur macOS,
**Ctrl ⇧ P** ailleurs). Cliquer dessus ouvre la palette de commandes de Herdr.

## En-têtes de pane

Chaque pane de terminal a un en-tête de 30 pixels, même quand il est seul dans son onglet.

![Deux panes avec leurs en-têtes, l'un survolé](images/islands-pane-headers.png)

- L'icône du programme (les agents en couleur d'accent) et le nom du pane (le nom donné, sinon celui du programme, par
  exemple « Claude Code » ou « zsh »).
- Pour les agents, le titre courant de l'agent après un point, par exemple « Claude Code · Refactor auth middleware ».
- Le dossier courant, le dossier personnel étant affiché `~`.
- L'état de l'agent : une marque et un mot court quand il travaille (**en cours**), attend une réponse (**attend une
  réponse**, en rouge) ou a terminé (**terminé**).
- **touches nvim** sur les panes qui font tourner Neovim (infobulle **Aide-mémoire des touches Neovim**) : ouvre un
  aide-mémoire des touches de Neovim.
- Au survol, quatre boutons à droite : diviser à droite, diviser en bas, zoomer / dézoomer, fermer.
- Cliquer sur l'en-tête donne le focus à ce pane. Le pane actif a un contour clair.

Clavier (macOS) : **Cmd+D** diviser à droite, **Cmd+Maj+D** diviser en bas, **Cmd+Maj+Entrée** zoomer, **Cmd+Maj+W**
fermer le pane, **Cmd+Alt+flèches** déplacer le focus, **Cmd+Alt+Maj+flèches** échanger des panes.

## Îlot Fichiers

L'îlot en haut de la colonne de gauche contient trois onglets, choisis avec un contrôle segmenté en haut de l'îlot :

- **Fichiers**, l'arbre des fichiers ([Arborescence de fichiers](filetree.fr.md)) ;
- **Modifications**, avec une pastille grise donnant le nombre de fichiers modifiés (masquée à 0) ;
- **Git** ([Graphe git](git-graph.fr.md)).

L'îlot reste toujours ouvert ; cliquer sur un segment ne fait que changer la vue. Le contrôle segmenté est aussi la
poignée de l'îlot pour le [déplacer](#déplacer-les-blocs-latéraux). Tant qu'un autre onglet est affiché, Git ne fait
aucun travail et Modifications ne fait que compter les fichiers modifiés pour sa pastille.

### Onglet Modifications

![L'onglet Modifications avec un diff](images/islands-changes.png)

Les modifications non commitées du dépôt courant, avec un diff et un commit en une étape. Il suit le
terminal actif : son dossier (ou celui de l'espace) et sa machine, il fonctionne donc aussi dans les espaces distants.

- En-tête : **Modifications**, « N fichiers », et le total des lignes ajoutées (vert) et retirées (rouge).
- Liste des fichiers (jusqu'à 1 000 fichiers, avec « Seuls les 1 000 premiers fichiers modifiés sont affichés » au-delà) :
  une lettre colorée (**A** ajouté ou nouveau, **M** modifié, **D** supprimé, **U** conflit), le dossier estompé et le
  nom du fichier, et les compteurs de lignes « +n » / « −n ». Cliquer sur un fichier affiche son diff ; cliquer à
  nouveau le désélectionne. Le diff du premier fichier s'ouvre tout seul.
- Diff : numéros de ligne, en-têtes de bloc, lignes ajoutées en vert et lignes retirées en rouge, défilement horizontal
  pour les longues lignes. Les nouveaux fichiers sont affichés en entier comme des lignes ajoutées. Limites : 1 500
  lignes par diff, longues lignes coupées avec « … (ligne tronquée) ».
- Messages : **Choisir un fichier pour voir ses modifications**, « Fichier binaire · pas de diff texte », « Fichier
  binaire modifié », « Pas de diff texte disponible », « Aperçu impossible pour ce fichier (binaire, trop gros ou
  illisible) ».
- **Barre de commit** : un champ **Message de commit** et un bouton **Commit** (actif dès qu'un message est saisi).
  **Entrée** ou le bouton commite **toutes les modifications, nouveaux fichiers compris** (pas d'indexation fichier
  par fichier). **Commit en cours…** pendant l'opération ; le champ se vide et la liste se rafraîchit à la fin.
  - Si de nouveaux fichiers vont être ajoutés (ou plus de 1 000 fichiers), le premier appui demande une confirmation :
    « N fichiers non suivis seront ajoutés au commit. Entrée à nouveau pour confirmer. » Appuyer à nouveau sur
    **Entrée** (ou recliquer) dans les 8 secondes.
  - En cas d'échec : **Échec du commit :** et le message de git.
  - **Échap** quitte le champ.
- États vides : **Chargement des modifications…**, **Aucune modification non commitée**, **Pas de dossier**, **Pas de
  dépôt git**.
- Rafraîchissement : les dépôts locaux se mettent à jour en direct quand les fichiers changent ; les dépôts distants
  toutes les 10 secondes tant que l'onglet est affiché.

## Menus du clic droit

![Le menu d'un espace sur un dépôt git](images/islands-menu-space.png)

Un petit menu s'ouvre au pointeur. Chaque entrée montre son raccourci clavier quand elle en a un. Utiliser la souris,
ou **↑** / **↓** pour se déplacer, **Entrée** pour exécuter et **Échap** pour fermer.

- **Menu d'un onglet** (clic droit sur un onglet) : **Renommer**, **Nouvel onglet**, **Fermer l'onglet** (rouge).
- **Menu d'un terminal** (clic droit dans un terminal ; Maj+clic droit quand son programme prend la souris) :
  **Copier** (la sélection ; dans les programmes qui prennent la souris comme Claude Code, sélectionner
  avec Maj+glisser), **Coller**, **Tout sélectionner**, puis **Renommer**, **Diviser à
  droite**, **Diviser en bas**, **Agrandir**, la destination des clics droits, **Fermer le pane** (rouge).
- **Menu d'un espace** (clic droit sur une tuile ou une ligne d'espace) : **Renommer** ; quand le dossier de l'espace est
  dans un dépôt git, **Nouveau worktree** et **Ouvrir un worktree** ; quand c'est un worktree lié, **Retirer le
  worktree** ; dans un dépôt git, **Nettoyer les branches…** (ouvre la fenêtre de
  [nettoyage des branches](branch-cleanup.fr.md)) ; **Navigateur…** (ouvre
  [Volchan's Herd › Règles par dossier](volchan-herd.fr.md#règles-par-dossier) dans l'onglet de cette machine, où
  s'ouvrent les liens, avec le dossier et la machine de l'espace préremplis) ; **Compte Claude…** quand la machine de l'espace a Claude Code (ou des règles de compte Claude
  par dossier), avec à droite le compte des nouveaux agents une fois ses règles lues (en ambre « {compte}, non connecté » quand il n'a pas de connexion ;
  ouvre [Volchan's Herd › Règles par dossier](volchan-herd.fr.md#règles-par-dossier) dans l'onglet de la machine de l'espace, sur son dossier) ; puis
  **Fermer l'espace** (rouge, Herdr demande une confirmation). Les entrées worktree
  ouvrent le dialogue worktree de Herdr. Elles et Nettoyer les branches… apparaissent un instant après l'ouverture du
  menu, une fois que git a répondu.

## Notifications

![Notifications](images/islands-toast.png)

Chaque notification, de Herdr ou d'un mod, s'affiche comme une carte en bas à droite :

- une tuile colorée : bleue pour une information, verte pour un succès, ambre pour un avertissement, rouge pour une
  erreur ; un titre qui se termine par « … » (par exemple « Push en cours… ») affiche la marque « en cours » ;
- le titre et une ligne de texte ; une sortie sur plusieurs lignes montre ses 4 dernières lignes en police à chasse
  fixe ;
- **Ouvrir** quand la notification a une action (par exemple la notification de mise à jour du setup ouvre Volchan's Herd
  › Mises à jour) ;
- une fine barre le long du bord inférieur qui rétrécit à mesure que le temps restant s'écoule (les erreurs n'en ont
  pas et restent jusqu'à leur fermeture) ;
- **x** pour la fermer sans lancer son action. Cliquer sur la carte lance l'action et la ferme.

Quand une machine distante demande une connexion, la carte indique « {machine} demande une connexion », montre la
commande `hc machine login <machine>` et un bouton **Copier** (qui devient **Copié**).

## Déplacer les blocs latéraux

![Déplacement du bloc Pull requests : contour en pointillés et copie du bloc](images/islands-drag.png)

Les blocs des deux colonnes latérales peuvent être réorganisés en faisant glisser leur en-tête : l'îlot Fichiers (par
son contrôle segmenté), DevPod, Ports redirigés, Saisie des temps, Pull requests et Projet GitHub.

- Appuyer sur l'en-tête et bouger de quelques pixels : le bloc se masque, un contour en pointillés de même taille montre
  où il atterrira, et une petite copie du bloc suit le pointeur.
- Passer au-dessus d'un autre bloc : le contour se place au-dessus (moitié haute) ou en dessous (moitié basse), dans
  l'une ou l'autre colonne latérale.
- Relâcher : le bloc prend la place du contour. Le nouvel ordre est enregistré dans la disposition et survit aux mises
  à jour.

Les barres Stats machine et Calendrier du jour en haut des colonnes restent où elles sont.

## Réglages

- **Opacité des îlots** : la valeur par défaut du setup dans
  `~/.config/herdr-app/mods/islands-workspace-chrome/settings.json`, la valeur réglée dans Herdr (gardée par les mises à jour du setup, une seule pour toute l'app, machines distantes
  comprises) dans
  `~/.config/herdr-app/data/islands-workspace-chrome/opacity.json` (mêmes clés, il l'emporte) :

  ```json
  { "opacity": 0.95, "main_opacity": 0.95 }
  ```

  `opacity` est le remplissage des îlots et des panneaux latéraux, `main_opacity` le fond des panes de terminal et de
  leurs en-têtes, de 0 (totalement transparent) à 1 (opaque). La valeur par défaut du setup est 0,95 : le fond d'écran
  transparaît légèrement. Les changements s'appliquent dès l'enregistrement du fichier. `opacity` et `main_opacity`
  partagent un curseur dans la [section Apparence](wallpaper.fr.md) de Volchan's Herd, qui règle les deux à la même valeur
  dans `opacity.json`.
- **Fond d'écran** : voir [Fond d'écran](wallpaper.fr.md).
- **Thème** : la disposition suit le thème choisi dans les réglages de Herdr.
- **Langue** : les libellés du setup suivent le sélecteur de la [fenêtre Volchan's Herd](volchan-herd.fr.md).
- **Raccourcis clavier** : `~/.config/herdr-app/keys.json`.

## D'où viennent les parties

La disposition et quatre de ses mods viennent du projet islands de
[github.com/CodeyPacker/herdr-mods](https://github.com/CodeyPacker/herdr-mods) (la disposition, l'habillage du rail et
de la barre du haut, la liste des espaces, la bande d'onglets, l'en-tête de pane). L'installeur les télécharge à un
commit enregistré et applique les modifications du setup. Ce que le setup y change de visible :

- un rail de tuiles à lettre à la place d'une large barre latérale, qui s'ouvre en tiroir au survol, avec les boutons
  du pied du rail (Conteneurs, Revive, Volchan's Herd sont nouveaux) et leurs badges ;
- trois colonnes au lieu d'une seule zone de travail : l'îlot Fichiers toujours ouvert (avec Modifications et Git), des
  panneaux latéraux, et la barre de session en bas ;
- la case **Commandes** dans la barre du haut, et des boutons de fenêtre dessinés sous Windows et Linux ;
- des actions worktree et des rappels de raccourcis dans les menus du clic droit, le dépôt de fichiers sur les onglets
  pour les ouvrir, un onglet par balayage ;
- des marques d'état discrètes à la place des indicateurs animés, le pane actif entouré, le thème qui n'est plus imposé ;
- le fond d'écran, les notifications, l'onglet Modifications et le déplacement des blocs, qui sont des mods propres au
  setup ;
- des libellés anglais et français ; des vérifications git et des interrogations périodiques plus légères.

L'onglet Modifications, les menus, les notifications et le contour de déplacement sont des mods du setup. Les parties
externes sont mises à jour avec le setup lui-même (Volchan's Herd › [Mises à jour](volchan-herd.fr.md#mises-à-jour)).

## Dépannage

- **La fenêtre ne ressemble pas aux images** : une autre disposition est active. Revenir sur **islands** avec le
  sélecteur de disposition de Herdr.
- **Le rail ne s'ouvre pas au survol** : amener le pointeur dessus et attendre un instant ; un balayage rapide jusqu'au
  bord de l'écran ne l'ouvre pas. **Cmd+B** masque tout le rail ; un nouvel appui le fait revenir.
- **Le bouton Conteneurs est absent** : la machine de l'espace affiché n'a pas la commande `docker`. Voir
  [Conteneurs](containers.fr.md).
- **Modifications indique « Pas de dépôt git »** : le terminal actif n'est pas dans un dépôt git. Donner le focus à un
  terminal qui l'est.
- **Échec du commit** : lire le message de git sous le champ. Causes fréquentes : pas d'identité git
  (`git config user.name` et `user.email`), ou un hook pre-commit qui a refusé le commit.
- **Un bloc manque dans une colonne latérale** : Projet GitHub se masque quand le dépôt n'a pas de projet ; les mods
  optionnels non installés n'ont pas de bloc. Les installer depuis la [fenêtre Volchan's Herd](volchan-herd.fr.md).
<!-- IMAGES:
islands-overview.png: the whole Herdr window on macOS, dark theme, with the wallpaper, English. Rail folded with 7 space tiles, left column (Machine stats bar, Files island on the tree of a demo repo "acme-shop", DevPod and Forwarded ports cards), centre with the top bar (space "acme-shop", tabs "auth refactor" active, "server") and two panes side by side (Claude Code and zsh) with their headers, right column (calendar bar, Timesheet, Pull requests with 2 PRs, GitHub project), session bar at the bottom. Neutral demo names only.
islands-rail-drawer.png: two shots side by side: the rail folded (tiles with state marks, dashed +) and the drawer open: rows "acme-shop" (shown), a worktree row "feat-billing" nested under it, "acme-web" with a yellow pill "feat/wishlist ↑2 ↓1", "billing-api", "infra", "docs-site", a home space "~"; no remote machine group; the rail foot labels at the bottom.
islands-rail-foot.png: the drawer open on the rail foot of an installed copy, labels visible in three groups (Docker Desktop 4.37.1 available, Revive | Volchan's Herd with its number pill, Add a machine, Herdr settings), with the Containers dot.
islands-topbar.png: the top bar alone: space name "acme-shop", tabs "auth refactor" (active, with x), "release notes" (waiting mark), "flaky tests" (done mark), "server", then +, and on the right the Commands box with ⇧⌘P.
islands-pane-headers.png: a tab split in two: left Claude Code pane header "Claude Code · Refactor auth middleware", ~/code/acme-shop, working mark; right zsh pane in ~/code/acme-shop/packages/server, hovered so the four buttons show; the left pane focused with its outline.
islands-changes.png: the Files island on the Changes tab for a demo repo: 5 files (one A new, three M, one D), +/- counts, the first file's diff shown, commit message typed in the field, Commit enabled. The segment shows "Changes 5".
islands-menu-space.png: the space menu opened on a space in a git repository: Rename (Shift F2 chip), New worktree, Open a worktree, Clean up branches…, Browser…, Claude account… (Claude Code on that machine), Close space in red; keyboard highlight on New worktree.
islands-toast.png: two notifications stacked: the info "Volchan's Herd update" with Open and its time bar, and a red error notification without bar.
islands-drag.png: mid-drag of the Pull requests block: the dashed outline in the left column under the Files island, a ghost card of the block (no pointer shown).
-->
