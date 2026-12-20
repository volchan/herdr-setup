Tu résous les conflits de mise à jour de mods Herdr dans ~/.config/herdr-app. Lis d'abord AGENTS.local.md de ce dossier (les règles de cette config) : n'écrase jamais un mod ou un layout par la version de GitHub, nos correctifs doivent survivre.

La liste des mods en conflit est à la fin de ce message. Traite-les un par un, dans l'ordre, et ne passe au suivant qu'une fois le précédent appliqué et vérifié. Pose une question à l'utilisateur seulement si deux intentions sont incompatibles et que tu ne peux pas trancher (une question à la fois, avec ta recommandation).

Pour chaque mod `<mod>` (un nom `layout:islands` désigne layouts/islands.json) :
1. État de départ : `git status` doit être propre (sinon commit `git -c user.name=herdr-local -c user.email=herdr@local commit -am "wip"`). `bin/herdr-mod-update details <mod>` montre les commits upstream et l'effet sur chaque fichier.
2. Nos intentions : compare notre version avec la base : `bin/herdr-mod-update merge <mod>` prépare .merge/<mod>/ (rien n'est touché), puis lis `git diff` entre la base (upstream.json, `~/.cache/herdr-upstream/`) et notre fichier. Relis progress.md et decision.md (s'ils existent) pour savoir pourquoi chaque correctif existe (fond verre, opacité, titres 13 px, boutons, lecture du compte Claude, etc.). Ne perds aucun de ces comportements.
3. Résolution : dans .merge/<mod>/, ouvre chaque fichier contenant `<<<<<<<` (ours = nos correctifs, upstream = nouveauté). Garde le comportement amont (corrections, nouvelles fonctions) ET nos correctifs. Si le code amont a changé la structure autour d'un de nos correctifs, réécris le correctif sur la nouvelle structure. Pas de commentaires dans le code. Plus aucun marqueur `<<<<<<<`, `=======`, `>>>>>>>` ne doit rester. Un fichier `<chemin>.CONFLICT` signale un fichier supprimé d'un côté et modifié de l'autre : garde ou supprime ce fichier selon le cas, puis supprime la note `.CONFLICT`.
4. Vérification avant d'appliquer : `node --check` sur chaque .js résolu ; pour un layout, `python3 -m json.tool`.
5. Application : `bin/herdr-mod-update apply <mod>` (sauvegarde, copie, met à jour la base dans upstream.json, commit). Il refuse s'il reste des marqueurs.
6. Contrôle visuel : `herdr-app status` (le champ `errors` doit être vide), puis `herdr-app shot /tmp/<mod>.png` et regarde la capture : la zone du mod doit avoir le même verre et les mêmes polices que les autres panneaux. Si ça casse, `git revert` du commit et explique pourquoi.

À la fin :
- Note la mise à jour dans progress.md, et dans decision.md si tu as fait un choix entre deux comportements.
- Lance `bin/herdr-mod-update status` : les mods traités ne doivent plus apparaître comme à mettre à jour.
- Résume en quelques lignes : mod par mod, ce qui vient d'amont, ce que tu as gardé de nos correctifs, ce que tu n'as pas pu vérifier.
