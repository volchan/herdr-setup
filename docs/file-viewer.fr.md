# Visionneuse de fichiers

[English](file-viewer.md)

La visionneuse de fichiers ouvre un fichier dans un pane à côté du terminal, en lecture seule : du code avec coloration
syntaxique, du Markdown rendu, ou une image. Elle fonctionne aussi pour les fichiers des espaces distants. Elle fait
partie de la base du setup.

![Un fichier TypeScript et un fichier Markdown côte à côte](images/file-viewer-code.png)

## Où la trouver

Il n'y a pas de bouton : elle s'ouvre depuis d'autres parties du setup, dans un pane ouvert à droite du pane actif.

- **Arborescence de fichiers** : double-clic sur un fichier, ou le sélectionner et appuyer sur **Entrée** (la façon par
  défaut d'ouvrir les fichiers). Les images s'ouvrent toujours ici. Le menu du clic droit de l'arbre a aussi une entrée
  d'aperçu formaté pour les fichiers Markdown. Une visionneuse déjà ouverte dans l'onglet est remplacée par la nouvelle.
  Voir [Arborescence de fichiers](filetree.fr.md).
- **Bande d'onglets** : déposer jusqu'à 4 fichiers depuis le Finder ou l'Explorateur sur les onglets du haut ; chacun
  s'ouvre dans sa propre visionneuse (les visionneuses déjà ouvertes dans cet onglet sont fermées d'abord). Voir
  [Islands](islands.fr.md#onglets).

Elle se ferme comme n'importe quel pane : le **x** de son en-tête, ou **Cmd+Maj+W** sous macOS (**Ctrl+Maj+X** sous
Windows et Linux).

## Prérequis

- herdr-core (`hc`), installé avec Herdr.
- Pour les images d'une machine distante : `scp` avec une connexion SSH par clé vers cette machine.
- macOS, Linux ou Windows.

## Fonctionnalités

- **Barre de chemin** : le chemin complet du fichier en haut, estompé, coupé s'il est trop long.
- **Code et texte** : en lecture seule, dans la police du terminal, avec la coloration syntaxique du thème. Le langage
  vient de l'extension du fichier (variantes de TypeScript et JavaScript, JSON, YAML, TOML, HTML, Vue, Svelte, scripts
  shell, et toutes les extensions que l'éditeur connaît). Les fichiers sans extension s'affichent en texte brut. Le
  texte se sélectionne, se copie et défile.
- **Markdown** (`.md`, `.markdown`, `.mdx`) : rendu, sélectionnable, avec défilement.
- **Images** (png, jpg, jpeg, gif, webp, bmp, ico, svg, avif) : ajustées au pane.
- **Gros fichiers** : coupés après 400 000 caractères, avec « … (fichier tronqué) » à la fin.
- **Fichiers distants** : le texte est lu via Herdr sur la machine de l'espace ; les images sont d'abord copiées avec
  `scp` (en mode SFTP : un nom avec des espaces ou des caractères spéciaux du shell est pris tel quel ; par la
  connexion de la carte Ports quand elle est active).
- **Dossiers protégés sur macOS** : les fichiers de Téléchargements, Documents ou Bureau sont lus via herdr-core, et
  s'ouvrent donc même si l'application n'a pas elle-même accès à ces dossiers.
- Les copies d'images sont supprimées à la fermeture du pane ; les restes de plus d'un jour sont nettoyés.

![Une image dans la visionneuse](images/file-viewer-image.png)

### États

- **Chargement…** pendant la lecture du fichier.
- **Aucun fichier** : le pane a été ouvert sans fichier.
- **Ce fichier n'est plus disponible** : le fichier a été déplacé ou supprimé.
- **Fichier binaire · pas d'aperçu** : le fichier n'est ni du texte ni une image prise en charge.
- **La copie scp a échoué** (ou le message propre à scp) : une image distante n'a pas pu être copiée.
- **Pas de cible ssh pour {machine}** : Herdr ne sait pas joindre cette machine en SSH.

## Réglages

Aucun. La police suit celle du terminal de Herdr et les couleurs suivent le thème.

## Dépannage

- **« Ce fichier n'est plus disponible »** : le fichier a été renommé, déplacé ou supprimé depuis l'ouverture de la
  visionneuse. Le rouvrir depuis l'arborescence de fichiers.
- **« Fichier binaire · pas d'aperçu »** : les archives, fichiers compilés et autres formats binaires ne peuvent pas
  être affichés. Les ouvrir avec leur propre application (menu du clic droit de l'arbre, ou **o** dans l'aperçu de
  l'arbre).
- **« La copie scp a échoué »** sur une image distante : vérifier que `ssh <machine>` fonctionne sans demande de mot de
  passe (connexion par clé).
- **Le fichier se termine par « … (fichier tronqué) »** : il dépasse 400 000 caractères ; l'ouvrir dans un éditeur pour
  voir la suite.

<!-- IMAGES:
file-viewer-code.png: a tab with three panes: a terminal on the left, a file viewer showing a TypeScript file (src/lib/cart.ts of a demo repo "acme-shop") with syntax colours, and a second viewer showing a rendered README.md with headings, a list and a code block. Path bars visible.
file-viewer-image.png: a viewer pane showing a picture file, path bar on top.
-->
