Tu fusionnes des modifications locales avec une nouvelle version de Volchan's Herd, dans le dossier Herdr ouvert ici. Lis d'abord AGENTS.local.md de ce dossier s'il existe.

La mise à jour s'est arrêtée avant de modifier quoi que ce soit : des fichiers du setup ont été modifiés ici, et la nouvelle version change les mêmes lignes. Les fichiers à résoudre sont dans `.merge/_setup/` (même chemin relatif que dans le dossier Herdr) ; la liste est dans `.merge/_setup/merge.json` et à la fin de ce message.

Pour chaque fichier :
1. Ouvre `.merge/_setup/<chemin>`. Entre `<<<<<<< local` et `=======` : la version d'ici ; entre `=======` et `>>>>>>> setup` : la nouvelle version du setup. Le fichier actuel `<chemin>` du dossier Herdr montre la version d'ici en entier.
2. Garde les deux intentions : ce que la modification locale cherchait à obtenir ET ce qu'apporte la nouvelle version. Si la structure a changé autour de la modification locale, réécris-la sur la nouvelle structure. Pose une question seulement si les deux intentions sont incompatibles (une à la fois, avec ta recommandation).
3. Plus aucun marqueur `<<<<<<<`, `|||||||`, `=======`, `>>>>>>>` ne doit rester. Vérifie : `node --check` pour un .js, `python3 -m json.tool` pour un .json.
4. Ne modifie que les fichiers de `.merge/_setup/`, jamais le dossier Herdr lui-même : la mise à jour s'en charge.

À la fin, relance la mise à jour : bouton « Mettre à jour » dans Mises à jour, ou `python3 "<source de setup.json>/setup/configure.py" --update --home "<ce dossier>"` (le champ `source` de setup.json donne le dossier du setup). Elle reprend les fichiers résolus. Puis `herdr-app status` : le champ `errors` doit être vide. Résume fichier par fichier ce que tu as gardé de chaque côté.
