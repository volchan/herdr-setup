# Fond d'écran

[English](background-settings.md)

La fenêtre Fond d'écran place une image derrière toute la fenêtre Herdr, de sorte que les îlots flottent par-dessus,
ou revient à la couleur unie du thème. Les changements s'appliquent aussitôt, sans redémarrer Herdr.

![La fenêtre Fond d'écran avec une image définie](images/background-settings-image.png)

## Où la trouver

- **Bouton du rail** : **Fond d'écran** (icône d'image), en bas du rail.
- **Fenêtre Volchan's Herd** : la ligne **Fond d'écran**, bouton **Modifier** (voir [Volchan's Herd](volchan-herd.fr.md#lignes-à-configurer)).

Elle s'ouvre comme une petite fenêtre déplaçable au-dessus de l'application assombrie. **Échap** (la touche dans
l'en-tête), **Terminé** ou un clic sur la zone assombrie la ferme.

## Prérequis

- La disposition islands (le fond d'écran est stocké dans la disposition).
- Pour choisir une image, le sélecteur de fichiers du système : intégré sur macOS et Windows ; sur Linux, `zenity`
  (GNOME et la plupart des bureaux) ou à défaut `kdialog` (KDE).
- herdr-core (`hc`), installé avec Herdr, qui copie l'image.

## Fonctionnalités

- **Aperçu** : une petite vue du fond d'écran actuel, ou **Couleur du thème** sur le fond uni quand il n'y en a pas.
- **Ajustement** : **Remplir** (l'image couvre toute la fenêtre, recadrée si besoin ; valeur par défaut) ou **Ajuster**
  (l'image entière est affichée, avec la couleur du thème autour). Actif seulement quand une image est définie.
- **Choisir une image…** : ouvre le sélecteur de fichiers du système. Formats acceptés : png, jpg, jpeg, webp, gif,
  bmp, avif. L'image est copiée dans `~/.config/herdr-app/backgrounds/` : déplacer ou supprimer l'original plus tard
  n'a donc pas d'importance. Le bouton affiche **Copie…** pendant la copie. L'ajustement actuel est conservé. La copie
  de l'ancien fond d'écran faite par cette fenêtre est supprimée. Annuler le sélecteur ne change rien.
- **Couleur unie du thème** : retire l'image et revient à la couleur de fond du thème. Quand aucune image n'est
  définie, elle est mise en évidence comme choix actuel.
- **Terminé** : ferme la fenêtre.

Le setup est livré avec un fond d'écran déjà défini. L'aspect translucide des îlots par-dessus l'image vient du réglage
d'opacité des îlots : voir [Islands](islands.fr.md#réglages).

![Toute la fenêtre avec un fond d'écran derrière les îlots](images/background-settings-app.png)

## Réglages

Aucun en dehors de la fenêtre. Le choix est enregistré dans le fichier de disposition
(`~/.config/herdr-app/layouts/islands.json`, `background`). Les mises à jour du setup le gardent, avec son image dans
`backgrounds/` : le fond d'écran du setup n'arrive qu'à la première installation.

## Dépannage

- **« Choisir une image png, jpg, webp, gif, bmp ou avif »** : le fichier choisi n'est pas dans l'un de ces formats.
- **« La copie a échoué »** (ou un autre message sous les boutons) : l'image n'a pas pu être copiée dans le dossier
  Herdr. Vérifier que le fichier existe toujours et qu'il est lisible, puis réessayer.
- **« Aucun sélecteur de fichiers trouvé : installer zenity ou kdialog »** (Linux) : installer l'un des deux avec le
  gestionnaire de paquets du système (par exemple `sudo apt install zenity`), puis réessayer.
- **« La disposition n'a pas pu être enregistrée »** (ou l'erreur de `herdr-app` sous les boutons) : le choix n'a pas
  atteint le fichier de disposition. Réessayer ; si cela persiste, lancer `herdr-app status` et regarder
  `~/.config/herdr-app/layout.error`.

<!-- IMAGES:
background-settings-image.png: the Wallpaper window with the setup's wallpaper set, Fill selected, preview showing the image, "Choose an image…", "Plain theme colour" as a quiet button, footer "Done".
background-settings-app.png: the whole Herdr window (islands layout, dark theme) over a wallpaper, with neutral demo spaces and tabs, showing the image through the gaps between islands.
-->
