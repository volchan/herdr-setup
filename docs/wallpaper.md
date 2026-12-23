# Wallpaper

[Français](wallpaper.fr.md)

The **Appearance** section of the Volchan's Herd window puts a picture behind the whole Herdr window, so the islands
float over it, or goes back to the theme's plain colour, and sets how see-through the islands are. Every choice
applies at once, without restarting Herdr: there is no button to confirm.

![The Appearance section with an image set](images/wallpaper-page.png)

## Where to find it

- **Volchan's Herd window**: **Appearance** in its sidebar, or the **Appearance** line of its Overview (see
  [Volchan's Herd](volchan-herd.md#overview)).
- **Command palette**: **Wallpaper** (also found with "fond d'écran", "background" or "image").

The sidebar on the left leads to the window's other sections. **Esc**, the **x** button or a click on the dimmed area
closes the window.

## Requirements

- The islands layout (the wallpaper is stored in the layout).
- herdr-core (`hc`), installed with Herdr, which copies the image on macOS and Linux (Windows copies it with
  PowerShell).
- For the section's previews, a tool that shrinks images and reads their size: `sips` (built into macOS), ImageMagick
  (`magick` or `convert`) on Linux, Windows PowerShell with System.Drawing (built in; it can't read webp). Without
  one, the section shows **No preview for this image**; the window still shows the wallpaper.

## Features

### Preview

A large view of the window, in 16:9: the wallpaper (or the theme colour) behind outlines of the islands, drawn at the
current islands opacity. It follows every change: image, fit and opacity.

The section never draws the full-size image, only small previews, made once per image in
`~/.config/herdr-app/backgrounds/previews/`. When they can't be made, the preview shows the theme colour with
**No preview for this image**, and the section tries again at most every 10 minutes. The window itself still shows the
wallpaper.

Drop an image file on the preview to use it. While a file is dragged over, the preview shows a dashed outline and
**Drop to apply**.

![An image dragged over the preview](images/wallpaper-drop.png)

### Image

- **Choose an image**: opens the system's file picker (its button reads **Use as wallpaper**). Accepted formats: png,
  jpg, jpeg, webp, gif, bmp. The image is copied into `~/.config/herdr-app/backgrounds/`, so moving or deleting the
  original later does not matter. The current fit is kept. Cancelling the picker changes nothing.
- **Theme colour**: removes the image and goes back to the theme's background colour. Hidden when no image is set.
- **Or drop an image on the preview**: the same as choosing it.

While the image is copied, the header reads **Copying {name}…** and the preview shows the same line. While a change
is saved (image, fit or theme colour), **Choose an image**, **Theme colour** and the fit buttons are dimmed (tooltip
**The wallpaper is being changed**). The old wallpaper stays until the new one is in place; then its previews are
deleted, and its copy too when this section made it (never the setup's own wallpaper), once the layout still shows the
new one a moment later.

![Copying a dropped image](images/wallpaper-copying.png)

### Image fit

- **Fill** (the default): the whole window, edges cropped.
- **Fit**: the whole image, bands of the theme colour around it.

With the theme colour, both are greyed out, with **Only with an image** on the right.

![The section with the theme colour](images/wallpaper-theme.png)

### Islands opacity

A slider from 40 to 100 %, in steps of 5. Lower, the wallpaper shows through the islands and the terminals' panel.
The preview follows while the slider moves; on release the value is saved and the islands and the terminals' panel
take it at once, with no mod reloading (an open window stays as it is). It sets both the `opacity` and `main_opacity`
settings of [Islands](islands.md#settings), for this machine. When the
value can't be saved, a red card **The opacity could not be saved** says so and the slider goes back to the saved
value.

### Header

Under the title, coloured by state:

- **Applied, already active** (green) with an image;
- **Theme colour, already active** (green) without one;
- **Copying {name}…** during a copy;
- **Nothing changed** (red) after an error.

When a choice fails, a red card under the buttons says what happened and what to do. The current wallpaper stays.

![A file that is not an image](images/wallpaper-error.png)

The setup ships with a wallpaper already set:

![The whole window with a wallpaper behind the islands](images/wallpaper-app.png)

## Settings

None besides the section. The wallpaper is saved in the layout file (`~/.config/herdr-app/layouts/islands.json`,
`background`); the opacity in `~/.config/herdr-app/data/islands-workspace-chrome/opacity.json` (`opacity` and
`main_opacity`: the slider writes the same value to both, from 0.4 to 1), which overrides the setup's default in
`mods/islands-workspace-chrome/settings.json`. Setup updates keep both, with the image in
`backgrounds/`: the setup's wallpaper only comes with the first install. The section's previews are in
`backgrounds/previews/`.

## Troubleshooting

- **"{name} is not an image"**: the file is not png, jpg, jpeg, webp, gif or bmp. Choose another one.
- **"Copying {name} failed"**: the image could not be copied into the Herdr folder. Check that the file still exists
  and can be read, then try again.
- **"The layout could not be saved"**: the choice did not reach the layout file. Try again; if it goes on, run
  `herdr-app status` and check `~/.config/herdr-app/layout.error`.
- **"The file picker did not open"**: the system's picker is missing or failed (on Linux, a desktop file chooser
  is needed). Drop the image on the preview instead.
- **"No preview for this image"**: the section could not make its previews: the tool is missing (ImageMagick on Linux)
  or can't read the image (webp on Windows, a damaged file). Only the section is affected; the window shows the
  wallpaper. The section tries again at most every 10 minutes.
- **"The opacity could not be saved"**: `opacity.json` could not be written (or isn't valid JSON). The slider is
  back to the saved value; try again in a moment.

<!-- IMAGES:
wallpaper-page.png: the Volchan's Herd window on its Appearance section, English, dark theme: sidebar with Appearance selected, title "Appearance", green "Applied, already active"; the preview with the setup's wallpaper behind island outlines; IMAGE with "Choose an image" and "Theme colour", drop hint; IMAGE FIT with Fill selected; ISLANDS OPACITY slider at 95 % with its line; footer "Esc to close".
wallpaper-theme.png: the same section with the theme colour: green "Theme colour, already active", the preview plain with island outlines, no Theme colour button, IMAGE FIT greyed with "Only with an image".
wallpaper-drop.png: the preview only, while a file is dragged over it: dashed accent outline, upload icon, "Drop to apply".
wallpaper-copying.png: the whole window during a copy of "evening-beach.webp": header and preview pill "Copying evening-beach.webp…", the old wallpaper still shown.
wallpaper-error.png: the controls under the preview after dropping "meeting-notes.pdf": red card "meeting-notes.pdf is not an image" with "Choose a png, jpg, webp, gif or bmp file. The current wallpaper stays."
wallpaper-app.png: the whole Herdr window (islands layout, dark theme) over the setup's wallpaper, with neutral demo spaces and tabs, showing the image through the gaps between islands.
-->
