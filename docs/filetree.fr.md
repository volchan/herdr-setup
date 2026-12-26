# Arborescence de fichiers

[English](filetree.md)

L'arborescence de fichiers montre le dossier du terminal actif sous forme d'arbre à la façon d'un IDE : état git sur
chaque fichier, nombre de lignes modifiées, résumé de la branche, recherche dans tout le dossier, aperçus, menu du clic
droit pour copier des chemins, créer, supprimer ou envoyer des fichiers à l'agent, et glisser-déposer. Elle suit le
pane actif d'un espace à l'autre et d'une machine distante à l'autre.

![L'arborescence avec les couleurs git, les compteurs de lignes et un résumé de branche d'une ligne](images/filetree-tree.png)

## Où la trouver

- Le premier onglet de l'**îlot Fichiers**, en haut de la colonne de gauche (voir
  [Islands](islands.fr.md#îlot-fichiers)).
- Mod optionnel : l'installer depuis la [fenêtre Volchan's Herd](volchan-herd.fr.md) (**Arborescence de fichiers**) s'il
  a été ignoré.

## Prérequis

- Rien à configurer. git sert aux couleurs et aux compteurs git quand le dossier est un dépôt.
- herdr-core (`hc`, installé avec Herdr) pour créer, supprimer et déposer des fichiers sur cet ordinateur.
- `scp` avec une connexion SSH par clé pour déposer des fichiers sur une machine distante.
- Facultatif : Neovim, si l'on choisit d'y ouvrir les fichiers (le mod propose de l'installer).
- Facultatif : Bun et un hook Claude Code, pour les couleurs d'activité et la liste Récents (voir
  [Réglages](#réglages)).
- Les icônes viennent du mod file-icons, installé avec le setup.
- macOS, Linux ou Windows.

## Origine et modifications du setup

L'arborescence vient de [github.com/cybertron288/herdr-mods](https://github.com/cybertron288/herdr-mods)
(`filetree`), lui-même un portage de claude-code-filetree. L'installeur la télécharge à un commit enregistré et
applique les modifications du setup :

- un double-clic ou **Entrée** ouvre le fichier dans un pane de [visionneuse de fichiers](file-viewer.fr.md) à côté du
  terminal (au lieu de l'application par défaut), avec une option pour l'ouvrir plutôt dans Neovim ; les images vont
  toujours dans la visionneuse ;
- création de fichiers et de dossiers, et suppression (vers la corbeille sur cet ordinateur), depuis le menu ou au
  clavier ;
- dépôt de fichiers depuis le Finder ou l'Explorateur dans un dossier de l'arbre, sur cet ordinateur ou une machine
  distante ; glisser des lignes vers d'autres applications ;
- un aspect compact pour l'îlot : le filtre d'abord, un résumé de branche d'une ligne, des icônes dans le menu, des
  boîtes de dialogue déplaçables ;
- les dossiers distants fonctionnent (un aller-retour par actualisation), actualisations plus légères, aucun
  travail quand la fenêtre est masquée ;
- un aide-mémoire des touches Neovim, ouvert depuis l'en-tête des panes Neovim.

Tous les libellés, ceux d'origine comme ceux ajoutés par le setup, suivent la langue du setup (français ou anglais).

## Fonctionnalités

### Ligne de filtre et outils

- Un champ de filtre (**Filtrer**) et un **×** pour l'effacer. Saisir du texte cherche dans tout le dossier, y compris les dossiers
  non ouverts (jusqu'à 200 résultats, 12 niveaux de profondeur, 5 dans le dossier personnel ; `node_modules`, `.git` et
  les dossiers de build sont ignorés). **Entrée** saute au résultat sélectionné. États : **Recherche…**, **Aucun résultat**.

  ![Saisir dans le filtre affiche les fichiers correspondants dans tous les dossiers](images/filetree-search.png)
- Deux pastilles de vue : **Arbre** et **Récents**.
- **⋯** affiche une ligne d'outils :
  - dans l'arbre : **↑** (**Dossier parent** : épingle le dossier parent), **⌂** (**Suit le pane actif** /
    **Revenir au dossier du pane actif**), fichiers cachés affichés ou non (**Masquer les fichiers cachés (.)** /
    **Afficher les fichiers cachés (.)**), **Σ** (**Afficher les tailles** / **Afficher les dates**), et **Tout replier** ;
  - dans Récents : **Vider la liste**.

Un dossier épinglé est libéré au changement d'espace.

### Résumé de la branche

Une ligne sous le filtre : la branche, les compteurs d'avance / de retard, le nombre de fichiers modifiés, nouveaux et
supprimés, et le total des lignes ajoutées et retirées ; ou **propre** ; ou **pas de dépôt git**.

### Arbre

- Les dossiers s'ouvrent d'un clic sur le chevron (ou **→** / **l**). Chaque fichier a son icône Material.
- Les noms sont colorés selon l'état git : modifié (jaune), nouveau ou non suivi (vert), supprimé (rouge, barré),
  conflit (rouge), renommé (bleu), ignoré (estompé) ; fichiers cachés atténués. Les liens symboliques montrent « ↪ ».
- À droite : la date (`14:32` aujourd'hui, `4 mars`, `mars 2024`) ou la taille (dossiers compris, « … » pendant le
  calcul) quand le panneau est assez large ; compteurs de lignes `+N` / `−N` sur les fichiers modifiés ; sur les
  dossiers, des pastilles avec le nombre de fichiers nouveaux (`?:N`), modifiés (`M:N`) et supprimés (`D:N`) à
  l'intérieur ; la lettre d'état.
- Les dossiers de plus de 2 000 entrées sont tronqués, avec une note.
- Faire glisser une ligne hors de l'arbre dépose le fichier dans une autre application.
- Faire glisser une ligne sur un dossier du même arbre l'y déplace (sur un fichier : dans le dossier de ce fichier).
  Un nom déjà présent dans ce dossier n'est pas touché ; un dossier ne peut pas aller dans lui-même. Une notification
  « Déplacé » ou « Déplacement incomplet » dit ce qui s'est passé. Le dossier sous le glissement est
  surligné ; rester 1 s sur un dossier fermé l'ouvre, pour descendre plus loin.
- Pied du panneau : le chemin sélectionné, et quand le hook Claude Code est actif, la dernière action git de l'agent (« commité
  3f9a2c1 Add checkout validation », « push en cours… », « échec : push »).
- États vides : **Aucun dossier**, **Dossier vide**, **Chargement des fichiers…**, **Impossible d'ouvrir ce dossier**.

### Ouvrir des fichiers

Double-clic sur un fichier ou **Entrée** : par défaut, il s'ouvre dans un pane de
[visionneuse de fichiers](file-viewer.fr.md) à droite du pane actif (une visionneuse déjà ouverte dans cet onglet est
remplacée). Les images s'y ouvrent toujours. Les autres choix se règlent dans [Réglages](#réglages) : Neovim dans un
nouveau pane, l'aperçu dans le panneau, l'application par défaut, ou une commande personnelle.

Si Neovim est choisi mais pas installé, une boîte de dialogue (**Neovim n'est pas installé**) propose de l'installer dans un nouveau pane (Homebrew, apt, dnf ou
apk ; sur Windows, le zip officiel).

### Aperçu

**p** ou **Espace** sur un fichier (ou l'entrée **Aperçu** du menu) l'affiche dans le panneau : code coloré, Markdown
rendu. L'en-tête a **‹** (**Retour à l'arbre (Échap)**), le chemin, **↗** (**Ouvrir avec l'app par défaut (o)**), **⧉** (**Copier
le chemin**) et **@** (**Envoyer à l'agent**). Quand les fichiers s'ouvrent dans l'application par défaut ou une commande
personnelle, les fichiers des espaces distants s'ouvrent ici à la place.

### Menu du clic droit

![Le menu du clic droit et la boîte de dialogue de suppression](images/filetree-menu.png)

Sur un fichier ou un dossier : **Aperçu formaté** (fichiers Markdown, dans un pane de visionneuse), **Modifier avec
Neovim**, **Aperçu** (dans le panneau), **Ouvrir avec l'app par défaut**, **Afficher dans le Finder** (**Afficher dans
le dossier** ailleurs que sous macOS), **Copier le chemin relatif**, **Copier le chemin absolu**, **Envoyer à
l'agent** ; puis **Nouveau fichier…**, **Nouveau dossier…** ; puis **Supprimer…** (en rouge). Un fichier d'un
espace distant s'ouvre avec l'application par défaut de cet ordinateur : il est d'abord copié dans
`~/.cache/herdr-filetree/<machine>/` (sur macOS, il est marqué comme téléchargé : Gatekeeper le vérifie avant que quoi
que ce soit ne l'exécute). Une page web (`.html`) s'ouvre plutôt dans le navigateur de cet ordinateur, par un tunnel
SSH vers un petit serveur web sur la machine (Python 3.7 ou plus récent) : les styles, scripts et images posés à côté
se chargent aussi. Le serveur ne sert que le dossier de la page et ce qu'il contient (un lien comme `../style.css` ne
se charge pas), à une adresse qui contient un jeton aléatoire de 128 bits (ni les autres utilisateurs de la machine ni
une page web ne peuvent la deviner) ; il n'écoute que sur `127.0.0.1` de la machine et s'arrête au bout de 4 heures,
sur tous les systèmes. L'affichage dans le Finder n'est proposé que sur cet ordinateur.

**Modifier avec Neovim** est proposé sur tous les fichiers sauf les images, sur cet ordinateur comme sur une machine
distante, quel que soit le réglage `open` : le fichier s'ouvre dans Neovim, dans un nouveau pane à droite du pane
actif. Neovim est aussi trouvé sur Windows (dans le `PATH`, ou là où la boîte de dialogue d'installation l'a mis) ;
quand il manque, la même boîte de dialogue d'installation s'affiche.

### Créer, supprimer, déposer

Ces actions s'ouvrent dans de petites fenêtres déplaçables au-dessus de l'application assombrie (**Échap** ou un clic à
l'extérieur les ferme).

- **Nouveau fichier** / **Nouveau dossier** (menu, ou **n** / **N**) : demande un nom et crée l'élément dans le dossier
  sélectionné. Erreurs : « Un nom ne peut pas être vide ni contenir / », « {name} existe déjà ».
- **Supprimer** (menu, ou **Suppr** / **Retour arrière**) : demande d'abord. Sur cet ordinateur, le fichier part à la
  corbeille ; un dossier part avec tout son contenu. Sur une machine distante, il n'y a pas de
  corbeille : la boîte de dialogue prévient en rouge que c'est définitif. Une notification indique ensuite « Mis à la
  corbeille » ou « Supprimé ».
- **Déposer des fichiers** depuis le Finder ou l'Explorateur sur l'arbre : une fenêtre (**Déposer dans…**) liste les
  fichiers déposés et affiche une arborescence de dossiers pour choisir où ils vont (le dossier sous le pointeur est proposé, sinon le dossier sélectionné). Les fichiers existants
  ne sont jamais écrasés. Une notification « Déposé » ou « Dépôt incomplet » dit ce qui a été copié, ce qui était déjà
  là et ce qui a échoué. Sur une machine distante, les fichiers sont copiés avec `scp` en mode SFTP :
  un nom avec des espaces ou des caractères spéciaux du shell arrive tel quel (un `scp` trop ancien pour ce mode est
  remplacé par `tar` à travers `ssh`).

### Envoyer à l'agent

**a** (ou l'entrée du menu, ou **@** dans l'aperçu) saisit `@chemin` dans l'agent de l'onglet affiché, comme une
mention, et remet le presse-papiers en place. Sans agent dans l'onglet : « Aucun agent dans cet onglet », « En lancer un,
puis renvoyer le chemin ».

### Récents et activité de Claude

Avec le hook Claude Code installé (voir [Réglages](#réglages)), l'arbre montre ce que Claude Code fait dans le
dossier : les fichiers qu'il lit clignotent en violet, ceux qu'il écrit en orange, les commits en vert, avec un fondu
sur 45 secondes ; les dossiers s'ouvrent d'eux-mêmes pour montrer l'activité ; un fichier mentionné avec `@` dans un
message est sélectionné. La vue Récents liste ces fichiers, les plus récents d'abord, avec une pastille L / É / C, le
dossier, « lu », « écrit » ou « commité » et l'âge ; **→** ou **l** affiche le fichier dans l'arbre. Sans le hook,
Récents reste vide : « Les fichiers que Claude lit et écrit ici s'affichent dans cette liste ».

![L'arbre montrant les lectures et les commits de Claude, et la vue Récents](images/filetree-activity.png)

### Touches Neovim

La pastille **touches nvim** dans l'en-tête d'un pane Neovim ouvre un aide-mémoire : **Touches Neovim**, « En mode
normal. Appuyer d'abord sur Échap si une touche tape du texte. », puis les modes, enregistrer et quitter, se déplacer,
éditer, chercher, fenêtres et onglets, aide.

### Clavier

Avec le panneau actif :

| Touche | Action |
|--------|--------|
| **j** / **k**, **↑** / **↓**, **Pg préc** / **Pg suiv**, **Début** / **Fin** | Se déplacer |
| **l** / **→**, **h** / **←** | Ouvrir / fermer un dossier |
| **Entrée** | Ouvrir le fichier |
| **Espace** | Ouvrir ou fermer un dossier, afficher l'aperçu d'un fichier |
| **p** | Aperçu |
| **y** / **Y** | Copier le chemin relatif / absolu |
| **a** | Envoyer `@chemin` à l'agent de l'onglet |
| **.** | Afficher ou masquer les fichiers cachés |
| **/** | Filtrer |
| **Échap** | Effacer le filtre ou la sélection ; dans un aperçu, retour à l'arbre |
| **1** / **2** | Arbre / Récents |
| **n** / **N** | Nouveau fichier / nouveau dossier |
| **Suppr** / **Retour arrière** | Supprimer |
| **o** | Dans un aperçu, ouvrir avec l'application par défaut |

## Réglages

Fichier facultatif `~/.config/herdr-app/mods/filetree/config.json` (conservé d'une mise à jour à l'autre). Sans lui, les
valeurs par défaut s'appliquent :

```json
{ "open": "pane", "column": "date", "activity": "reads and writes", "follow": true }
```

| Clé | Valeurs | Par défaut |
|-----|---------|------------|
| `open` | `"pane"` : visionneuse de fichiers à côté du terminal ; `"nvim"` : Neovim dans un nouveau pane ; `"preview"` : dans le panneau ; `""` : l'application par défaut ; tout autre texte : une commande, avec `{path}` et `{dir}` remplacés | `"pane"` |
| `column` | `"date"` ou `"size"` : la colonne affichée en premier | `"date"` |
| `activity` | `"reads and writes"`, `"reads"`, `"writes"` : quelle activité de Claude Code est affichée ; toute autre valeur la désactive | `"reads and writes"` |
| `follow` | `true` : les dossiers s'ouvrent d'eux-mêmes pour montrer l'activité de Claude | `true` |

Un fichier invalide affiche une notification « filetree : config.json n'est pas valide » et les valeurs par défaut
s'appliquent.

**Hook d'activité Claude Code** (facultatif, non installé par le setup) : les couleurs d'activité et la liste Récents
ont besoin d'un hook Claude Code qui lance `bun "$HOME/.config/herdr-app/mods/filetree/bridge.ts"` (Bun requis) à
l'envoi d'un message et à chaque utilisation d'un outil de fichier ou Bash. Voir le README du projet d'origine pour les
réglages exacts du hook.

## Dépannage

- **« Aucun dossier »** : aucun terminal n'est actif et l'espace n'a pas de dossier. Cliquer dans un terminal.
- **« Impossible d'ouvrir ce dossier »** : le dossier n'existe plus ou n'est pas lisible.
- **Pas de couleurs git** : le dossier n'est pas dans un dépôt git.
- **Les fichiers s'ouvrent dans l'application par défaut au lieu d'un pane** (ou l'inverse) : vérifier `open` dans
  `config.json`.
- **Récents reste vide** : le hook Claude Code n'est pas installé (voir [Réglages](#réglages)).
- **Un glisser-déposer vers une machine distante échoue** : `scp` a besoin d'une connexion SSH par clé vers cette machine.
- **Une page web distante ne s'ouvre pas** : la machine a besoin de `python3` (3.7 ou plus récent), et cet ordinateur
  de `curl` ou `wget`.

<!-- IMAGES:
filetree-tree.png: the Files island on the tree of a demo repo on branch feat/auth-refactor: branch summary line, folders with ?:/M:/D: chips, a deleted file struck through, date column, footer with the selected path.
filetree-search.png: the filter field with "cart" typed and two results, one selected.
filetree-menu.png: the right-click menu open on a Markdown file (all items, delete in red), and next to it the delete dialog for a file on this computer ("goes to the Trash" text, Cancel and red Delete).
filetree-activity.png: two states: the tree with files coloured for read, written and committed, footer showing a "committed 3f9a2c1" chip; and the Recent view with 4 rows (R, W, C pills, ages).
-->
