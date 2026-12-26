# Fond d'écran

[English](wallpaper.md)

La section **Apparence** de la fenêtre Volchan's Herd place une image derrière toute la fenêtre Herdr, de sorte que les
îlots flottent par-dessus, ou revient à la couleur unie du thème, et règle la transparence des îlots. Chaque choix
s'applique aussitôt, sans redémarrer Herdr : il n'y a pas de bouton pour valider.

![La section Apparence avec une image définie](images/wallpaper-page.png)

## Où le trouver

- **Fenêtre Volchan's Herd** : **Apparence** dans sa barre latérale, ou la ligne **Apparence** de son Aperçu (voir
  [Volchan's Herd](volchan-herd.fr.md#aperçu)).
- **Palette de commandes** : **Wallpaper** (aussi trouvée avec « fond d'écran », « background » ou « image »).

La barre latérale à gauche mène aux autres sections de la fenêtre. **Échap**, le bouton **x** ou un clic sur la zone
assombrie ferme la fenêtre.

## Prérequis

- La disposition islands (le fond d'écran est stocké dans la disposition).
- herdr-core (`hc`), installé avec Herdr, qui copie l'image sur macOS et Linux (Windows la copie avec PowerShell).
- Pour les aperçus de la section, un outil qui réduit les images et lit leur taille : `sips` (fourni avec macOS),
  ImageMagick (`magick` ou `convert`) sur Linux, Windows PowerShell avec System.Drawing (fourni ; il ne lit pas le
  webp). Sans cet outil, la section affiche **Pas d'aperçu pour cette image** ; la fenêtre affiche quand même le fond d'écran.

## Fonctionnalités

### Aperçu

Une grande vue de la fenêtre, en 16:9 : le fond d'écran (ou la couleur du thème) derrière les contours des îlots,
dessinés à l'opacité actuelle des îlots. Elle suit chaque changement : image, ajustement et opacité.

La section ne dessine jamais l'image en taille réelle, seulement de petits aperçus, faits une fois par image dans
`~/.config/herdr-app/backgrounds/previews/`. Quand ils ne peuvent pas être faits, l'aperçu montre la couleur du thème
avec **Pas d'aperçu pour cette image**, et la section réessaie au plus toutes les 10 minutes. La fenêtre elle-même
affiche toujours le fond d'écran.

Déposer un fichier image sur l'aperçu pour l'utiliser. Pendant qu'un fichier passe dessus, l'aperçu affiche un contour
en pointillés et **Déposer pour appliquer**.

![Une image glissée sur l'aperçu](images/wallpaper-drop.png)

### Image

- **Choisir une image** : ouvre le sélecteur de fichiers du système (son bouton indique **Utiliser comme fond**).
  Formats acceptés : png, jpg, jpeg, webp, gif, bmp. L'image est copiée dans `~/.config/herdr-app/backgrounds/` :
  déplacer ou supprimer l'original plus tard n'a donc pas d'importance. L'ajustement actuel est conservé. Annuler le
  sélecteur ne change rien.
- **Couleur du thème** : retire l'image et revient à la couleur de fond du thème. Masqué quand aucune image n'est
  définie.
- **Ou déposer une image sur l'aperçu** : revient à la choisir.

Pendant la copie, l'en-tête indique **Copie de {name}…** et l'aperçu affiche la même ligne. Pendant l'enregistrement
d'un changement (image, ajustement ou couleur du thème), **Choisir une image**, **Couleur du thème** et les boutons
d'ajustement sont estompés (infobulle **Le fond d'écran est en cours de modification**). L'ancien fond reste en place
jusqu'à ce que le nouveau soit prêt ; ses aperçus sont alors supprimés, et sa copie aussi quand cette section l'a faite (jamais le fond d'écran du setup), une fois que la disposition montre
toujours le nouveau un moment plus tard.

![Copie d'une image déposée](images/wallpaper-copying.png)

### Ajustement de l'image

- **Remplir** (par défaut) : toute la fenêtre, bords rognés.
- **Ajuster** : l'image entière, avec des bandes de la couleur du thème autour.

Avec la couleur du thème, les deux sont grisés, avec **Seulement avec une image** à droite.

![La section avec la couleur du thème](images/wallpaper-theme.png)

### Opacité des îlots

Un curseur de 40 à 100 %, par pas de 5. Plus bas, le fond d'écran se voit à travers les îlots et le panneau des
terminaux. L'aperçu suit pendant que le curseur bouge ; au relâchement, la valeur est enregistrée et les îlots comme
le panneau des terminaux la prennent aussitôt, sans rechargement de mod (une fenêtre ouverte reste telle quelle). Il
règle à la fois `opacity` et `main_opacity` d'[Islands](islands.fr.md#réglages), pour cette machine. Quand la valeur ne peut pas être enregistrée, une carte rouge
**L'opacité n'a pas pu être enregistrée** le dit et le curseur revient à la valeur enregistrée.

### En-tête

Sous le titre, coloré selon l'état :

- **Appliqué, déjà actif** (vert) avec une image ;
- **Couleur du thème, déjà active** (vert) sans image ;
- **Copie de {name}…** pendant une copie ;
- **Rien n'a changé** (rouge) après une erreur.

Quand un choix échoue, une carte rouge sous les boutons dit ce qui s'est passé et quoi faire. Le fond actuel reste en
place.

![Un fichier qui n'est pas une image](images/wallpaper-error.png)

Le setup est livré avec un fond d'écran déjà défini :

![Toute la fenêtre avec un fond d'écran derrière les îlots](images/wallpaper-app.png)

## Réglages

Aucun en dehors de la section. Le fond d'écran est enregistré dans le fichier de disposition
(`~/.config/herdr-app/layouts/islands.json`, `background`) ; l'opacité dans
`~/.config/herdr-app/data/islands-workspace-chrome/opacity.json` (`opacity` et `main_opacity` : le curseur écrit
la même valeur dans les deux, de 0,4 à 1), qui l'emporte sur la valeur par défaut du setup dans
`mods/islands-workspace-chrome/settings.json`. Les mises à jour du setup gardent les deux, avec l'image dans
`backgrounds/` : le fond d'écran du setup n'arrive qu'à la première installation. Les aperçus de la section sont dans
`backgrounds/previews/`.

## Dépannage

- **« {name} n'est pas une image »** : le fichier n'est pas en png, jpg, jpeg, webp, gif ou bmp. En choisir un autre.
- **« La copie de {name} a échoué »** : l'image n'a pas pu être copiée dans le dossier Herdr. Vérifier que le
  fichier existe toujours et qu'il est lisible, puis réessayer.
- **« La disposition n'a pas pu être enregistrée »** : le choix n'a pas atteint le fichier de disposition.
  Réessayer ; si cela continue, lancer `herdr-app status` et regarder `~/.config/herdr-app/layout.error`.
- **« Le sélecteur de fichiers ne s'est pas ouvert »** : le sélecteur du système manque ou a échoué (sur Linux,
  il faut un sélecteur de fichiers du bureau). Déposer l'image sur l'aperçu à la place.
- **« Pas d'aperçu pour cette image »** : la section n'a pas pu faire ses aperçus : l'outil manque (ImageMagick sur
  Linux) ou ne lit pas l'image (webp sur Windows, fichier abîmé). Seule la section est concernée ; la fenêtre affiche le
  fond d'écran. La section réessaie au plus toutes les 10 minutes.
- **« L'opacité n'a pas pu être enregistrée »** : `opacity.json` n'a pas pu être écrit (ou n'est pas du JSON
  valide). Le curseur revient à la valeur enregistrée ; réessayer dans un moment.

<!-- IMAGES:
wallpaper-page.png: the Volchan's Herd window on its Appearance section, English, dark theme: sidebar with Appearance selected, title "Appearance", green "Applied, already active"; the preview with the setup's wallpaper behind island outlines; IMAGE with "Choose an image" and "Theme colour", drop hint; IMAGE FIT with Fill selected; ISLANDS OPACITY slider at 95 % with its line; footer "Esc to close".
wallpaper-theme.png: the same section with the theme colour: green "Theme colour, already active", the preview plain with island outlines, no Theme colour button, IMAGE FIT greyed with "Only with an image".
wallpaper-drop.png: the preview only, while a file is dragged over it: dashed accent outline, upload icon, "Drop to apply".
wallpaper-copying.png: the whole window during a copy of "evening-beach.webp": header and preview pill "Copying evening-beach.webp…", the old wallpaper still shown.
wallpaper-error.png: the controls under the preview after dropping "meeting-notes.pdf": red card "meeting-notes.pdf is not an image" with "Choose a png, jpg, webp, gif or bmp file. The current wallpaper stays."
wallpaper-app.png: the whole Herdr window (islands layout, dark theme) over the setup's wallpaper, with neutral demo spaces and tabs, showing the image through the gaps between islands.
-->
