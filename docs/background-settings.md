# Wallpaper

[Français](background-settings.fr.md)

The Wallpaper window puts a picture behind the whole Herdr window, so the islands float over it, or goes back to
the theme's plain colour. Changes apply immediately, without restarting Herdr.

![The Wallpaper window with an image set](images/background-settings-image.png)

## Where to find it

- **Rail button**: **Wallpaper** (picture icon), at the bottom of the rail.
- **Volchan's Herd window**: the **Wallpaper** row, **Change** button (see [Volchan's Herd](volchan-herd.md#rows-to-set-up)).

It opens as a small movable window over the dimmed app. **Esc** (the key box in the header), **Done** or a click on
the dimmed area closes it.

## Requirements

- The islands layout (the wallpaper is stored in the layout).
- To choose an image, the system's file picker: built in on macOS and Windows; on Linux, `zenity` (GNOME and most
  desktops) or else `kdialog` (KDE).
- herdr-core (`hc`), installed with Herdr, which copies the image.

## Features

- **Preview**: a small view of the current wallpaper, or **Theme colour** on the plain background when there is none.
- **Fit**: **Fill** (the default: the image covers the whole window, cropped if needed) or **Fit** (the whole image
  is shown, with the theme colour around it). Only active when an image is set.
- **Choose an image…**: opens the system file picker. Accepted formats: png, jpg, jpeg, webp, gif, bmp, avif. The
  image is copied into `~/.config/herdr-app/backgrounds/`, so moving or deleting the original later does not
  matter. The button reads **Copying…** during the copy. The current fit is kept. The previous wallpaper copy made by
  this window is deleted. Cancelling the picker changes nothing.
- **Plain theme colour**: removes the image and goes back to the theme's background colour. When no image is set,
  it is highlighted as the current choice.
- **Done**: closes the window.

The setup ships with a wallpaper already set. The islands' see-through look over the image comes from the islands
opacity setting: see [Islands](islands.md#settings).

![The whole window with a wallpaper behind the islands](images/background-settings-app.png)

## Settings

None besides the window. The choice is saved in the layout file (`~/.config/herdr-app/layouts/islands.json`,
`background`). Setup updates keep it, with its image in `backgrounds/`: the setup's wallpaper only comes with the
first install.

## Troubleshooting

- **"Choose a png, jpg, webp, gif, bmp or avif image"**: the picked file is not one of these formats.
- **"The copy failed"** (or another message under the buttons): the image could not be copied into the Herdr
  folder. Check that the file still exists and can be read, then try again.
- **"No file picker found: install zenity or kdialog"** (Linux): install one of them with the system's package
  manager (for example `sudo apt install zenity`), then try again.
- **"The layout could not be saved"** (or the `herdr-app` error under the buttons): the choice did not reach the
  layout file. Try again; if it persists, run `herdr-app status` and check `~/.config/herdr-app/layout.error`.

<!-- IMAGES:
background-settings-image.png: the Wallpaper window with the setup's wallpaper set, Fill selected, preview showing the image, "Choose an image…", "Plain theme colour" as a quiet button, footer "Done".
background-settings-app.png: the whole Herdr window (islands layout, dark theme) over a wallpaper, with neutral demo spaces and tabs, showing the image through the gaps between islands.
-->
