# Barre de session Claude Code

[English](session-bar.md)

La barre de session est la fine barre en bas de la fenêtre. À gauche, elle montre le dossier du terminal actif, sa
branche git et ses compteurs, et les agents qui attendent une action. À droite, quand le terminal actif fait tourner
Claude Code, elle montre le modèle, l'effort, et la part utilisée de la fenêtre de contexte et des quotas de 5 heures
et de 7 jours.

![La barre de session sur un pane Claude Code : dossier, branche, compteurs git, pastilles d'agents, modèle et jauges](images/session-bar-wide.png)

## Où la trouver

- En bas de la fenêtre, sous les panes et les colonnes latérales (voir
  [Islands](islands.fr.md#plan-de-la-disposition)).
- Mod optionnel, proposé quand Claude Code est installé : l'installer depuis la
  [fenêtre Volchan's Herd](volchan-herd.fr.md) (**Barre de session Claude Code**) s'il a été ignoré.

## Prérequis

- git pour la branche et les compteurs.
- Claude Code pour la partie droite, avec le plugin Claude Code de la barre. Le setup installe sa propre copie du
  plugin, `session-bar@herdr-setup`, à l'installation du mod (elle remplace l'original `session-bar@herdr-mods`, qui
  écrit dans un mauvais dossier sous Windows).
- Les espaces distants fonctionnent aussi (`sh` sur la machine distante).
- macOS, Linux ou Windows (`sh` de Git for Windows).

## Origine et modifications du setup

La barre vient de [github.com/cybertron288/herdr-mods](https://github.com/cybertron288/herdr-mods)
(`session-bar`). L'installeur la télécharge à un commit enregistré et applique les modifications du setup :

- **pastilles d'agents** : les agents qui travaillent, attendent une réponse ou ont terminé, avec une carte au survol
  qui les liste tous ;
- **machines distantes** : l'état git et les informations Claude Code des terminaux d'autres machines sont affichés
  (auparavant, rien) ;
- une interrogation périodique plus légère, et aucune quand la fenêtre est masquée ;
- l'aspect du setup : texte à chasse fixe, compteurs en pastilles, dossier complet `~/…`, modèle et effort dans une
  seule pastille ;
- une pastille de compte (voir plus bas).

Tous les libellés de la barre (infobulles, menu git, notifications, pastille du routeur, carte Claude Code) suivent la
langue du setup.

## Fonctionnalités

### Côté gauche

- **Dossier** : le dossier du pane actif, avec le dossier personnel écrit `~` (chemin complet dans l'infobulle).
- **Branche** (accent) : un clic la copie (« Copié »). Infobulle « Suit origin/main · cliquer pour copier ».
  Affiche « détachée » quand HEAD est détaché.
- **↑ N** (infobulle « N commits à envoyer ») et **↓ N** (« N commits à récupérer ») : un clic sur l'un ou l'autre ouvre le menu git.
- Compteur des **modifications** (crayon, infobulle « Non commités : N (non suivis : M) · ouvrir les modifications »)
  et **conflits** (avertissement rouge, « N fichiers en conflit · ouvrir les modifications ») : un clic amène l'arborescence de l'îlot Fichiers au premier plan.
- Compteur des fichiers **indexés** et compteur des **stashs**, quand la barre est assez large.
- **Pastilles d'agents** : jusqu'à 3 agents qui ne sont pas inactifs (moins sur une barre étroite), les plus urgents
  d'abord (attend une réponse, puis terminé, puis en cours), chacune teintée de la couleur de son état et nommée d'après
  son espace ; les agents en trop se replient en « +n ». Un clic sur une pastille donne le focus au pane de cet agent.
  Le survol des pastilles affiche une carte qui liste chaque agent avec son espace, sa machine, son pane ou onglet, et
  son état.

![La carte des agents au survol, listant chaque agent avec son état](images/session-bar-agents.png)

### Menu git

![Le menu git ouvert depuis les compteurs de push et de pull](images/session-bar-git.png)

Depuis **↑** ou **↓** : **Push de N commits** (vers la branche amont), **Pull de N commits** (fast-forward uniquement),
**Fetch** (« mettre à jour ↑ ↓ depuis le dépôt distant »). Une notification suit : « Push en cours… », puis « Push terminé »
avec la dernière ligne de git, ou « Échec du push » avec son erreur (de même pour pull et fetch).

### Côté droit (Claude Code)

Affiché seulement quand le pane actif fait tourner Claude Code.

- **Pastille du modèle** (accent) : par exemple « Opus 5.5 · high » (l'effort s'affiche quand la barre est assez large) ;
  l'infobulle donne l'identifiant complet du modèle et la taille de la fenêtre de contexte.
- **Jauges** : **ctx** (fenêtre de contexte), **5h** et le quota de 7 jours (**7j**), chacune avec une petite barre et
  un pourcentage. Une jauge passe en ambre à 80 % et en rouge à 95 %. Sur une barre étroite, seule ctx est affichée.
- **Pastille Routeur** : seulement si le plugin Claude Code tiers cc-model-router est installé : « Routeur actif »,
  « coupé » ou « désactivé », avec une infobulle qui explique l'état.
- **Pastille de compte** : avec plusieurs comptes Claude Code sur la machine (voir
  [Plusieurs comptes Claude Code](../README.fr.md#plusieurs-comptes-claude-code)), le compte de la session, nommé
  d'après son organisation, avec l'infobulle « Compte Claude : {nom} ({dossier}) ». Le plugin écrit le dossier de
  config de la session ; avec un seul compte, la pastille reste cachée. Avec des
  [règles par dossier](../README.fr.md#compte-par-dossier), une session qui tourne sur un autre compte que celui que
  donne maintenant son dossier (elle a démarré avant la règle) affiche la pastille en ambre, même avec un seul compte,
  avec l'infobulle « Démarré sur {compte} avant la règle. Les nouveaux agents de ce dossier démarrent sur {règle} ».
  Un fichier
  `~/.local/state/herdr-session-bar/<terminal id>.account` qui contient un nom (écrit par exemple par une ligne d'état
  Claude Code personnalisée) passe avant l'organisation, et c'est la seule source pour un terminal sur une machine
  distante.
- Un clic sur le modèle, une jauge ou la pastille Routeur ouvre une carte : **CLAUDE CODE**, le modèle, l'effort et la
  taille du contexte, une ligne par jauge, et « mis à jour il y a N min ».

![La carte Claude Code : modèle, effort, taille du contexte et jauges](images/session-bar-claude.png)

Les valeurs viennent du plugin Claude Code, qui les écrit au début d'une session et après chaque tour. Le setup
installe le plugin dans chaque compte Claude Code ; l'effort de dernier recours est celui du `settings.json` de ce
compte.

### Tailles

- 900 pixels et plus : toutes les jauges, 3 pastilles d'agents.
- De 620 à 900 : effort, compteurs staged et stash, 2 pastilles d'agents.
- Plus étroit : la jauge ctx seule, 1 pastille d'agent.

## Réglages

Aucun dans la barre. Le plugin Claude Code a une option : une ligne sous l'invite de Claude Code avec les mêmes
informations, pour un usage hors de Herdr. Elle est désactivée par défaut.

## Dépannage

- **La partie droite reste vide** avec Claude Code actif : le plugin est absent ou n'a encore rien écrit. Vérifier que
  `session-bar@herdr-setup` est installé et activé dans Claude Code (`/plugin`), puis envoyer un message dans Claude
  Code. Relancer l'installeur réinstalle le plugin. Si le plugin d'origine a été installé à la main :
  `claude plugin uninstall session-bar@herdr-mods`.
- **Windows, la barre reste vide** : le plugin d'origine écrit dans le mauvais dossier ; la copie du setup corrige cela.
  Voir le [README](../README.fr.md#dépannage).
- **Seul le dossier est affiché** : le dossier n'est pas un dépôt git.
- **« Échec du push »** : lire le message de git dans la notification (pas de branche amont, push rejeté, pas d'accès).

<!-- IMAGES:
session-bar-wide.png: the full-width bar on a focused Claude Code pane in a demo repo: folder, branch, ↑ ↓ counts, changed, staged, stash, three agent chips plus "+1", "Pro", "Opus 5.5 · high", ctx, 5h and 7d meters.
session-bar-agents.png: the agents hover card open with 4 agents (asking, done, working, working), none idle.
session-bar-git.png: the git menu open from ↑ (push, pull, fetch); may be re-shot.
session-bar-claude.png: the Claude Code card: model line with effort and context size, three meters with bars, "updated 0 min ago".
-->
