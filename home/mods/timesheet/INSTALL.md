# Mod timesheet (Temps) pour Herdr : installation par un agent

Ce fichier s'adresse à l'agent (Claude Code ou autre) à qui on a donné ce zip. Suivre ces étapes, dans l'ordre, et ne
poser une question que s'il est impossible de trancher seul.

Le mod : la feuille de temps Atiméüs dans la sidebar de Herdr (mois en cours, saisie multi-projets, commentaires
rédigés par Claude à partir des commits, rappel à 17h15). Il appelle Atiméüs depuis cet ordinateur, via `claude -p` et
le connecteur claude.ai « Atimeus ». Son backend, `mods/timesheet/temps.py`, s'exécute directement depuis le dossier du
mod : rien à copier sur une autre machine.

## 1. Préparer
- Le dossier Herdr est `~/.config/herdr-app` (ou `$HERDR_APP_HOME`). Lire son `AGENTS.md` (et `CLAUDE.md` s'il existe).
- Si c'est un dépôt git, commiter l'état actuel avant de toucher à quoi que ce soit.
- Dézipper : le dossier `timesheet/` va dans `~/.config/herdr-app/mods/timesheet/`. Si un mod `timesheet` (ou son ancien
  nom `temps`) existe déjà, le sauvegarder en `mods/<nom>.bak-<date>` et le signaler.
- Prérequis sur cet ordinateur : `claude` (Claude Code, connecté) et `python3` (`python` sous Windows). Sur les machines
  des spaces liés aux projets : `git` et `claude` connecté, pour les commentaires proposés (sans eux, seule la
  proposition manque).

## 2. Vérifier le compte Claude Code qui voit Atiméüs
- Comptes possibles sur cet ordinateur : `~/.claude` (par défaut) et chaque dossier `~/.claude-*` qui contient un
  `.claude.json` (un compte lancé avec `CLAUDE_CONFIG_DIR`).
- Pour chacun, demander à Claude les outils Atimeus qu'il voit (`CLAUDE_CONFIG_DIR=<dossier>` devant la commande pour
  un autre compte que celui par défaut) :
  `claude -p "List the names of the tools whose name contains atimeus. Do not call any." --model haiku`
- Un seul compte en liste : c'est lui. Plusieurs : demander lequel. Aucun : s'arrêter et demander à la personne de
  connecter « Atimeus » dans claude.ai (Paramètres → Connecteurs), puis recommencer.
- Le compte se choisit dans les réglages du panneau, section **Agent** (enregistré dans `mods/timesheet/config.json` :
  `"agent": { "id": "claude", "configDir": "<dossier>" }`, sans `configDir` pour le compte par défaut). Sans choix, le
  premier compte qui atteint Atiméüs est gardé automatiquement.
- Vérifier le backend : `python3 ~/.config/herdr-app/mods/timesheet/temps.py demo` affiche `null`.

## 3. Ajouter le panneau au layout
- Layout affiché : `shared("layout")` dans `shared.json`, fichier `layouts/<nom>.json`. Un layout livré par Herdr
  (listé dans `installed.json`) ne doit pas être modifié : le cloner d'abord
  (`herdr-app do layout.clone '{"name":"<nom>","as":"<nom>-perso"}'`). Le layout islands a déjà le panneau.
- Ajouter ce bloc dans la colonne de la sidebar (à côté des autres panneaux) :

```json
{ "id": "timesheet", "type": "block", "content": { "mod": "timesheet" },
  "size": { "px": 340 }, "min": 340, "max": 340 }
```

## 4. Vérifier
- `herdr-app check ~/.config/herdr-app/mods/timesheet` passe ; `herdr-app status` ne montre pas d'erreur.
- Le panneau affiche « Lecture d'Atiméüs… » puis le mois (1 à 2 minutes la première fois) : `herdr-app shot` pour le
  voir. Sur cet ordinateur, `~/.local/state/herdr/atimeus-AAAA-MM.json` apparaît.
- Dans les réglages (roue crantée), la rangée du compte choisi, section **Agent**, affiche « Atiméüs prêt ».
- Commiter (si git) et indiquer à la personne : roue crantée du panneau pour lier chaque projet au space de son dépôt
  (commentaires préremplis depuis les commits) ou le passer en saisie manuelle.

## En cas de blocage
- « claude -p sans résultat » / « connecteur refusé » / « Connecteur Atiméüs à reconnecter » : reconnecter Atimeus sur
  claude.ai (Paramètres → Connecteurs).
- « Pas d'Atiméüs pour ce compte » : choisir dans **Agent** le compte de l'organisation qui a le connecteur.
- « Connexion Claude expirée » : bouton **Se reconnecter** (panneau ou réglages), ou `claude auth login` dans un terminal
  (avec `CLAUDE_CONFIG_DIR=<dossier>` pour un autre compte que celui par défaut).
- Pas de commentaire proposé : la machine du space lié est injoignable ou son `claude` est déconnecté ; **Proposer un
  commentaire** dans l'éditeur dit pourquoi. Lire et enregistrer Atiméüs n'en dépendent pas.
- Fichiers, dans `~/.local/state/herdr/` de cet ordinateur : cache `atimeus-AAAA-MM.json`, projets `tasks.json`,
  brouillons `temps-drafts.json`, journal des enregistrements `temps-journal.jsonl`, sauvegardes
  `temps-backup-<jour>.json`, commentaires proposés `temps-propositions-projets.json`.
