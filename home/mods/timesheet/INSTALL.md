# Mod timesheet (Temps) pour Herdr : installation par un agent

Ce fichier s'adresse à l'agent (Claude Code ou autre) à qui on a donné ce zip. Suis ces étapes, dans l'ordre,
et ne pose qu'une question si tu ne peux pas trancher seul.

Le mod : la feuille de temps Atiméüs dans la sidebar de Herdr (mois en cours, saisie multi-projets, commentaires
rédigés par Claude à partir des commits, rappel à 17h15). Il appelle Atiméüs via `claude -p` et le connecteur
claude.ai « Atimeus », sur une machine : le devpod de la personne ou son Mac.

## 1. Préparer
- Le dossier Herdr est `~/.config/herdr-app` (ou `$HERDR_APP_HOME`). Lis son `AGENTS.md` (et `CLAUDE.md` s'il existe).
- Si c'est un dépôt git, commite l'état actuel avant de toucher à quoi que ce soit.
- Dézippe : le dossier `timesheet/` va dans `~/.config/herdr-app/mods/timesheet/`. Si un mod `timesheet` (ou son ancien nom `temps`)
  existe déjà, sauvegarde-le en `mods/<nom>.bak-<date>` et dis-le.

## 2. Choisir la machine des appels Atiméüs
- Candidats : ce Mac (`null`) et les machines de `herdr-app ls` (champ `machine` des spaces, souvent un devpod).
- Garde celle où `claude` voit les outils Atimeus. Test, sur chaque candidat (`hc run --on <machine> -- bash -lc '…'`
  pour une machine distante) :
  `claude -p "List the names of the tools whose name contains atimeus. Do not call any." --model haiku`
- Une seule répond : prends-la. Plusieurs : demande laquelle. Aucune : arrête-toi et demande à la personne de
  connecter « Atimeus » dans claude.ai (Paramètres → Connecteurs), puis recommence.

## 3. Installer le backend sur cette machine
- `mkdir -p ~/.local/state/herdr` puis copie `mods/timesheet/temps.py` dans `~/.local/state/herdr/temps.py` (le backend garde son nom)
  (machine distante : `hc run --on <machine> …` pour le dossier, et une copie adaptée : `scp` vers `<machine>.devpod`
  pour un devpod DevPod, sinon passe le contenu en base64 dans `hc run`).
- Vérifie : `python3 ~/.local/state/herdr/temps.py demo` affiche `null`.

## 4. Ajouter le panneau au layout
- Layout affiché : `shared("layout")` dans `shared.json`, fichier `layouts/<nom>.json`. Un layout livré par Herdr
  (listé dans `installed.json`) ne doit pas être modifié : clone-le d'abord (`herdr-app do layout.clone '{"name":"<nom>","as":"<nom>-perso"}'`).
- Ajoute ce bloc dans la colonne de la sidebar (à côté des autres panneaux), avec la machine choisie
  (`"machine": null` pour ce Mac) :

```json
{ "id": "timesheet", "type": "block", "content": { "mod": "timesheet", "props": { "machine": "<machine>" } },
  "size": { "px": 340 }, "min": 340, "max": 340 }
```

## 5. Vérifier
- `herdr-app check ~/.config/herdr-app/mods/timesheet` passe ; `herdr-app status` ne montre pas d'erreur.
- Le panneau affiche « Lecture d'Atiméüs… » puis le mois (1 à 2 minutes la première fois) : `herdr-app shot` pour le voir.
  Sur la machine, `~/.local/state/herdr/atimeus-AAAA-MM.json` apparaît.
- Commite (si git) et dis à la personne : roue crantée en bas à droite du panneau pour lier chaque projet au space
  de son repo (commentaires préremplis depuis les commits) ou le passer en saisie manuelle.

## Si ça coince
- « claude -p sans résultat » / « connecteur refusé » : reconnecter Atimeus sur claude.ai.
- Données en cache : `~/.local/state/herdr/atimeus-AAAA-MM.json` ; journal des enregistrements : `temps-journal.jsonl`.
