# Installer ce setup (pour un agent)

Tu installes le setup Herdr de ce dépôt sur la machine de la personne.

1. Demande-lui quels mods optionnels garder : montre la sortie de `python3 setup/configure.py --list`
   (`python` sur Windows ; si Python manque, montre le tableau « Mods » du README).
2. Lance l'installeur depuis la racine du clone, sans question interactive :
   - macOS / Linux : `./install.sh --mods <ids séparés par des virgules>`
   - Windows : `.\install.ps1 --mods <ids>`
   Il installe Herdr et ses dépendances si besoin, sauvegarde `~/.config/herdr-app`, copie le setup.
   Sur macOS sans Command Line Tools, il lance leur installation et s'arrête : relance-le une fois finie.
   Sur Linux, il utilise `sudo` pour installer python3 et git : préviens la personne.
3. Vérifie : `herdr-app check ~/.config/herdr-app/mods/<mod>` pour chaque mod installé doit répondre « check passed ».
4. Si Herdr est ouvert, `herdr-app do layout.switch '{"name":"islands"}'` ; sinon, dis-lui d'ouvrir Herdr.
5. Mods à configurer ensuite, seulement s'ils ont été choisis :
   - pull-requests : `gh auth login` (GitHub) ou `az login` (Azure DevOps) ;
   - temps : suis `home/mods/temps/INSTALL.md` (connecteur Atimeus) ;
   - calendar-day : macOS demande l'accès au Calendrier au premier affichage.
6. Les mises à jour arrivent seules (notification dans Herdr). Ne modifie pas le clone à la main : il sert de source.
