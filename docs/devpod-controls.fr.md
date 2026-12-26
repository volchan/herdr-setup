# Contrôles DevPod

[English](devpod-controls.md)

Contrôles DevPod liste les workspaces DevPod (conteneurs de développement) de cet ordinateur avec leur état, et
permet de démarrer, arrêter, redémarrer, reconstruire, supprimer ou créer un workspace sans quitter Herdr. Chaque
opération s'exécute en arrière-plan avec son propre journal, et Herdr envoie une notification quand elle est terminée. Le mod empêche
aussi ssh, et donc Herdr, de réveiller sans prévenir un workspace arrêté.

![La carte DevPod avec un workspace en marche, un arrêté et un en reconstruction, et la carte Ports en dessous](images/devpod-controls-card.png)

## Où le trouver

- **La carte DevPod** : un îlot dans la colonne de gauche de la disposition islands, au-dessus de la carte Ports. La
  déplacer en la faisant glisser par son en-tête.
- **Le menu d'actions** : le bouton **⋯** au bout d'une ligne de workspace.
- **Nouveau workspace DevPod** : le bouton **+** dans l'en-tête de la carte.
- La confirmation, les logs et la création s'ouvrent dans de petites fenêtres au-dessus de la fenêtre Herdr ; un clic
  à côté ou **Échap** les ferme.

## Prérequis

- **DevPod**, l'application de bureau, installée dans `/Applications/DevPod.app` (macOS). Le mod utilise l'outil en
  ligne de commande inclus dans l'application (`/Applications/DevPod.app/Contents/MacOS/devpod-cli`), pas un `devpod`
  trouvé dans le `PATH`. L'installer depuis [devpod.sh](https://devpod.sh) ou avec Homebrew :

  ```sh
  brew install --cask devpod
  ```

- Au moins un fournisseur DevPod configuré dans l'application (Docker, par exemple).
- macOS uniquement : le setup ne le propose que sous macOS.
- Python 3 dans `/usr/bin/python3` pour la garde ssh (présent sous macOS une fois les outils en ligne de commande
  installés : `xcode-select --install`).

Sous Linux et Windows, la carte affiche **DevPod indisponible** : le mod ne cherche l'application DevPod qu'à son
emplacement macOS.

## Fonctionnalités

### La carte

- En-tête : **DevPod** et un bouton **+** (**Créer un workspace**).
- Une ligne par workspace : une icône d'état, le nom du workspace, une pastille d'état et le bouton **⋯**
  (**Actions**).

  | État | Icône | Pastille |
  |------|-------|----------|
  | En marche | coche verte | **en marche** |
  | Arrêté | grise | **arrêté** |
  | Occupé (DevPod travaille dessus) | ambre | **occupé** |
  | Autre | rouge | l'état, ou **inconnu** |

  Survoler le nom pour voir l'état brut de DevPod.
- Pendant qu'une opération lancée depuis la carte s'exécute sur un workspace, sa ligne affiche une icône ambre et **Démarrage…**,
  **Arrêt…**, **Redémarrage…**, **Reconstruction…**, **Suppression…** ou **Création…**. Un workspace en cours de
  création apparaît comme une ligne supplémentaire avant que DevPod ne le liste.
- La liste défile quand elle est plus longue que la carte.
- La carte lit DevPod toutes les 30 secondes, ou toutes les 5 secondes pendant qu'une opération s'exécute ou qu'un
  workspace est occupé. Elle cesse de lire tant que la fenêtre Herdr est masquée.

### Le menu d'actions

- **Logs** (toujours).
- Quand le workspace n'est pas occupé : **Démarrer** (ou **Arrêter** quand il est en marche), **Redémarrer**,
  **Reconstruire**, puis **Supprimer** en rouge.
- Un workspace occupé ne propose que **Logs**.

![Le menu d'actions ouvert sur un workspace en marche : Logs, Arrêter, Redémarrer, Reconstruire et un Supprimer rouge](images/devpod-controls-menu.png)

### Confirmation

**Démarrer** s'exécute aussitôt. Les autres demandent d'abord confirmation, dans une fenêtre dont le titre reprend l'action et
le workspace (« Reconstruire api ? ») :

| Action | Avertissement |
|--------|---------------|
| **Arrêter** | Le workspace DevPod s'arrête : les terminaux et agents de son espace sont coupés. |
| **Redémarrer** | Un arrêt puis un démarrage. Ce qui tourne dedans est coupé. |
| **Reconstruire** | Le conteneur est recréé. Ce qui tourne dedans est coupé, et cela peut prendre plusieurs minutes. |
| **Supprimer** | Le workspace DevPod et son conteneur sont supprimés. |

Boutons : **Annuler** et l'action (rouge pour Arrêter et Supprimer). La touche **Échap** ou la pastille **Esc** ferme
la fenêtre.

![Confirmation avant de supprimer un workspace](images/devpod-controls-confirm.png)

### Opérations et notifications

- Chaque opération s'exécute dans un terminal Herdr en arrière-plan, si bien que sa sortie est un journal en direct. Une seule
  opération à la fois par workspace ; des opérations sur deux workspaces différents peuvent s'exécuter en parallèle.
- Reconstruire recrée le conteneur (`devpod up --recreate`) ; Redémarrer est un arrêt suivi d'un démarrage.
- En cas de succès, une notification : « DevPod api démarré » (ou arrêté, redémarré, reconstruit, supprimé, créé).
- En cas d'échec, une notification d'erreur : « DevPod api : reconstruction en échec » avec « Code de sortie 1. Ouvrir
  les logs (icône fichier) pour voir pourquoi. »

### Logs

- **Logs · {workspace}**, avec l'opération et son état : « reconstruction · en cours », « terminé », « échec (code
  1) », « terminal de logs supprimé ».
- Sans opération lancée depuis la carte, la fenêtre affiche les logs de DevPod lui-même pour le workspace (« logs du
  workspace »).
- Les 400 dernières lignes, actualisées chaque seconde ; la vue suit la fin à mesure qu'elle s'allonge. Fermer avec la
  croix **x** ou **Échap**.

![La fenêtre de logs d'une reconstruction en cours](images/devpod-controls-logs.png)

### Nouveau workspace DevPod

- « D'où vient le projet » :
  - **Dépôt GitHub** (par défaut) : `owner/repo` (interprété comme `github.com/owner/repo`) ou n'importe quelle URL git
    (`https://…`, `git@…`, `ssh://…`).
  - **Dossier local** : un chemin, ou **Parcourir…** pour le choisir dans le sélecteur de dossier du système.
- **NOM** : facultatif ; minuscules, chiffres et tirets. Sans nom, DevPod en choisit un d'après la source.
- Erreurs sous les champs : « Utiliser owner/repo ou une URL git », « Choisir un dossier ou saisir son chemin
  absolu », « Nom : minuscules, chiffres et tirets ».
- **Annuler** / **Créer**. **Entrée** dans n'importe quel champ crée le workspace ; **Échap** ferme la fenêtre.
- Le workspace est créé sans ouvrir d'IDE (`--ide none`) : l'ouvrir depuis un espace Herdr sur cette machine.

![La fenêtre Nouveau workspace DevPod, avec un dépôt GitHub (à gauche) et avec un dossier local et son erreur (à droite)](images/devpod-controls-new.png)

### La garde ssh

Après chaque opération, la carte exécute `~/.config/herdr-app/bin/devpod-ssh-guard --install`. Ce script modifie les entrées
DevPod de `~/.ssh/config` pour qu'une connexion ssh vers un workspace qui ne tourne pas soit refusée (« devpod api is
Stopped: not started by ssh ») au lieu de le démarrer en silence. Un espace Herdr sur un workspace arrêté reste donc
déconnecté jusqu'au démarrage du workspace. Seules les lignes `ProxyCommand` de DevPod sont modifiées ; le reste du
fichier est conservé tel quel.

## Réglages

Aucun. La carte liste tous les workspaces que renvoie `devpod list`.

## Dépannage

- **DevPod indisponible** (rouge) : l'outil en ligne de commande DevPod n'a pas répondu. Vérifier que l'application est
  installée dans `/Applications/DevPod.app` et qu'elle s'ouvre. Sous Linux et Windows, c'est normal.
- **Aucun workspace** : DevPod n'a pas encore de workspace. En créer un avec **+**.
- **Une ligne affiche « inconnu »** : DevPod n'a pas pu lire l'état de ce workspace (son fournisseur est arrêté, Docker ne
  tourne pas…). Ouvrir **Logs** pour voir le message de DevPod.
- **Une opération a échoué** : ouvrir **Logs** depuis le menu **⋯**, lire la fin de la sortie, corriger la cause
  (Docker arrêté, disque plein, erreur de devcontainer) et relancer l'opération.
- **Un espace Herdr sur un workspace DevPod ne se connecte pas** : le workspace est arrêté et la garde ssh refuse de le
  démarrer. Le démarrer avec **Démarrer** depuis la carte.
- **La reconstruction est longue** : elle recrée le conteneur à partir de son image et de son fichier devcontainer ;
  plusieurs minutes, c'est normal. La ligne affiche **Reconstruction…** jusqu'à la fin.

<!-- IMAGES:
devpod-controls-card.png: the DevPod card with three fictive workspaces: "acme-web" running (green), "billing-api" stopped (grey), "infra" with "Rebuilding…" (amber icon). Ports card visible under it.
devpod-controls-menu.png: the actions menu open on the "acme-web" row: Logs, Stop, Restart, Rebuild, separator, Delete in red.
devpod-controls-confirm.png: confirmation window "Delete acme-web?" with the red alert tile, the warning "The DevPod workspace and its container are deleted." in red, buttons Cancel and Delete (red).
devpod-controls-logs.png: Logs · infra window, status "rebuild · running", a dozen lines of fictive DevPod output (no real paths or hosts).
devpod-controls-new.png: two crops side by side: New DevPod workspace with GitHub repository selected ("acme/storefront", NAME empty); and with Local folder selected and the red error "Pick a folder or type its absolute path".
-->
