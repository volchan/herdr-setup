Fusionner des modifications locales avec une nouvelle version de Volchan's Herd, dans le dossier Herdr ouvert ici. Lire d'abord AGENTS.local.md de ce dossier s'il existe.

La mise à jour s'est arrêtée avant de modifier quoi que ce soit : des fichiers du setup ont été modifiés ici, et la nouvelle version change les mêmes lignes. Les fichiers à résoudre sont dans `.merge/_setup/` (même chemin relatif que dans le dossier Herdr) ; la liste est dans `.merge/_setup/merge.json` et à la fin de ce message.

Périmètre : uniquement cette fusion. Ne rien changer d'autre, ni dans ces fichiers ni ailleurs : aucune autre correction, fonction, traduction, refactorisation, nettoyage ou doc, aucun commit, jamais de `git push`. Tout le reste repéré en chemin (un bug, une traduction manquante, un défaut antérieur à la fusion) n'est pas corrigé : le lister dans le résumé sous « Repéré, non traité » ; la personne le demandera à part.

Pour chaque fichier :
1. Ouvrir `.merge/_setup/<chemin>`. Entre `<<<<<<< local` et `=======` : la version d'ici ; entre `=======` et `>>>>>>> setup` : la nouvelle version du setup. Le fichier actuel `<chemin>` du dossier Herdr montre la version d'ici en entier.
2. Garder les deux intentions : ce que la modification locale cherchait à obtenir ET ce qu'apporte la nouvelle version. Si la structure a changé autour de la modification locale, la réécrire sur la nouvelle structure. Poser une question seulement si les deux intentions sont incompatibles (une à la fois, avec une recommandation). La personne voit la sortie dans Mises à jour, pas le terminal : poser la question en texte simple à la fin du message, sans outil de question ni menu, puis s'arrêter ; la réponse arrive comme message suivant.
3. Plus aucun marqueur `<<<<<<<`, `|||||||`, `=======`, `>>>>>>>` ne doit rester. Vérifier : `node --check` pour un .js, `python3 -m json.tool` pour un .json.
4. Ne modifier que les fichiers de `.merge/_setup/`, jamais le dossier Herdr lui-même : la mise à jour s'en charge.

À la fin, relancer la mise à jour : bouton « Mettre à jour » dans Mises à jour, ou `python3 "<source de setup.json>/setup/configure.py" --update --home "<ce dossier>"` (le champ `source` de setup.json donne le dossier du setup). Elle reprend les fichiers résolus. Puis `herdr-app status` : le champ `errors` doit être vide. Résumer fichier par fichier ce qui a été gardé de chaque côté.

En dernier, une fois tout ce qui précède fait : écrire un court résumé (les fichiers fusionnés, ce qui a été gardé de chaque côté, une liste « Repéré, non traité » s'il y a lieu) dans `.merge/_setup.summary.md`, puis fermer cette session : `hc kill "$HC_TERMINAL_ID"` (PowerShell : `hc kill $env:HC_TERMINAL_ID`). Mises à jour voit le terminal se fermer, revérifie et affiche le résumé. Tant qu'une question à la personne attend sa réponse, ne pas la fermer.
