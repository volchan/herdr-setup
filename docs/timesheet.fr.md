# Saisie des temps Atiméüs

[English](timesheet.md)

Le panneau de saisie des temps Atiméüs affiche la feuille de temps du mois sous forme de grille de jours ouvrés
colorés selon leur état, et indique ce qu'il reste à faire : jours en retard, aujourd'hui, commentaires manquants.
Un clic sur un jour ouvre un éditeur où déclarer le temps par projet, en quarts de journée, avec des commentaires que
Claude rédige à partir des commits git du jour. Le panneau parle à Atiméüs via Claude Code et le connecteur
**Atimeus** de claude.ai : rien n'est saisi sur le site d'Atiméüs.

![Le panneau Temps](images/timesheet-panel.png)

## Où le trouver

- **Le panneau Temps** : dans la colonne de droite de la disposition islands, sous la barre du calendrier et au-dessus
  du panneau Pull requests. Il grandit et rétrécit avec le nombre de semaines affichées. Le déplacer en le faisant glisser
  par son en-tête.
- **L'éditeur de jour** : cliquer sur un carré de jour, ou sur le bandeau des tâches à faire.
- **Les réglages du temps** : l'engrenage à droite de l'en-tête du panneau, ou **Réglages** sur Saisie des temps
  Atiméüs dans **Volchan's Herd › Mods** (même quand le panneau est masqué ; le lien **Volchan's Herd** de l'en-tête
  y ramène).
- **La légende** : survoler l'icône (i) de l'en-tête.
- **Le sélecteur de mois** : cliquer sur le nom du mois dans l'en-tête.

## Prérequis

- **Claude Code** (`claude`), connecté, sur cet ordinateur : Atiméüs est appelé d'ici.
- Le connecteur **Atimeus** de claude.ai, relié au compte Atiméüs : sur claude.ai, **Paramètres › Connecteurs**,
  trouver Atimeus et le connecter. Claude Code utilise les connecteurs du compte claude.ai avec lequel il est connecté ;
  avec plusieurs comptes sur cet ordinateur, celui à utiliser se choisit dans les réglages (**Agent**).
- **Python 3** sur cet ordinateur (`python3`, ou `python` sous Windows).
- **git** et **Claude Code** (connecté) sur les machines des espaces liés aux projets, pour les commentaires rédigés à
  partir des commits. Sans eux, seuls les commentaires proposés manquent.
- macOS uniquement : le setup le propose sous macOS une fois Claude Code présent sur cet
  ordinateur. `--all` ne l'installe pas : seulement sur demande (`--add timesheet`).

### Installer le connecteur Atiméüs

Le mod vient avec le setup (à choisir dans la fenêtre Volchan's Herd). Son backend, `temps.py`, s'exécute sur cet
ordinateur directement depuis le dossier du mod : rien à copier. Les étapes ci-dessous suivent `mods/timesheet/INSTALL.md`,
qu'un agent de code peut aussi exécuter (« installer le mod timesheet en suivant mods/timesheet/INSTALL.md »).

1. **Connecter le connecteur.** Sur claude.ai, ouvrir **Paramètres › Connecteurs** et connecter Atimeus, avec le compte
   claude.ai sous lequel Claude Code est connecté sur cet ordinateur.

2. **Choisir le compte.** Ouvrir les réglages (engrenage de l'en-tête du panneau) : la section **Agent** vérifie les
   comptes Claude Code de cet ordinateur. Avec plusieurs comptes, choisir celui dont l'organisation a le connecteur. La
   rangée du compte choisi doit dire **Atiméüs prêt**. Sans choix, le premier compte qui atteint Atiméüs est gardé.

   Pour vérifier à la main, demander à Claude quels outils Atimeus il voit (il doit en lister) :

   ```sh
   claude -p "List the names of the tools whose name contains atimeus. Do not call any." --model haiku
   ```

   Pour un autre compte que celui par défaut, faire précéder la commande de son dossier :
   `CLAUDE_CONFIG_DIR=~/.claude-work claude -p "…" --model haiku`.

3. **Placer le panneau** (uniquement pour une disposition autre qu'islands, qui l'a déjà). Ajouter ce bloc à une
   colonne de la barre latérale de la disposition (cloner une disposition fournie par Herdr avant de la modifier) :

   ```json
   { "id": "timesheet", "type": "block", "content": { "mod": "timesheet" },
     "size": { "px": 340 }, "min": 340, "max": 340 }
   ```

4. **Vérifier.** Le panneau affiche **Lecture d'Atiméüs…**, puis le mois (une à deux minutes la première fois).
   `~/.local/state/herdr/atimeus-YYYY-MM.json` apparaît sur cet ordinateur.

5. **Lier les projets aux espaces** : ouvrir les réglages (engrenage) et lier chaque projet à l'espace Herdr de son
   dépôt, ou le passer en saisie manuelle. Voir [Réglages](#réglages).

## Fonctionnalités

### En-tête

- **Temps**, puis le mois affiché avec un chevron (sélecteur de mois). Le nom du mois est de la couleur d'accent quand
  ce n'est pas le mois en cours ; l'année s'ajoute quand ce n'est pas l'année en cours.
- Un cadenas quand le mois est verrouillé dans Atiméüs ; son infobulle dit **mois complété**, **mois validé** ou
  **mois clôturé**.
- Un indicateur d'heure de la dernière lecture, à côté du bouton d'actualisation ; infobulle « Dernière lecture
  d'Atiméüs · mise à jour auto à 17:15 ».
- Le bouton **Actualiser** (une icône d'activité pendant que le panneau lit Atiméüs), la légende (i), l'engrenage
  **Réglages**.

### Le bandeau des tâches à faire

Une ligne sous l'en-tête affiche le point le plus urgent. Un clic dessus (ou sur sa pastille) le traite. Par ordre de
priorité :

| Bandeau | Pastille | Clic |
|---------|----------|------|
| **Projet sans espace** (alerte, rouge) : « Saisie automatique sans espace lié : Acme Platform » | **Régler** | ouvre les réglages |
| « 3 jours à rattraper en novembre · lun. 24, mar. 25, ven. 28 » (le mois précédent est encore ouvert, le mois en cours est affiché) | **Voir** | affiche ce mois |
| « 2 jours à rattraper · lun. 14, mar. 15 · + aujourd'hui » (jours en retard) | **Saisir** | ouvre le premier |
| **Aujourd'hui à saisir** (accent) : « Cliquer pour saisir la journée » (après l'heure de « Demander la journée en cours ») | **Saisir** | ouvre aujourd'hui |
| « 2 commentaires à ajouter · mer. 9, jeu. 10 » (ambre, jours déclarés sans commentaire) | **Compléter** | ouvre le premier |
| **À jour** (vert) : « 15/23 j déclarés sur 5 semaines » | | ouvre le dernier jour ouvert |

L'infobulle du bandeau donne le détail.

![Variantes du bandeau : jours en retard, aujourd'hui à saisir, commentaires à ajouter, à jour](images/timesheet-banners.png)

### La grille

- Une ligne par semaine, du lundi au vendredi, pour chaque semaine qui contient un jour du mois (quelques jours des
  mois voisins apparaissent donc aussi). L'étiquette de la semaine (« S51 », infobulle « semaine du 14 déc. ») est
  à gauche et le total de la semaine à droite (« 2,5/5 », rouge quand la semaine a un jour en retard, avec une coche
  verte quand elle est complète).
- Des carrés de jour, colorés selon leur état (survoler l'icône (i) pour la légende) :

  | État | Signification |
  |------|---------------|
  | **Déclaré, commenté** | la journée entière est déclarée, chaque ligne a un commentaire |
  | **Déclaré, sans commentaire** | la journée entière est déclarée, un commentaire manque |
  | **Partiel** (ambre) | moins d'une journée déclarée ; infobulle « 0,5 j sur 1 » |
  | **En retard** (rouge) | un jour ouvré passé où rien n'est déclaré |
  | **Aujourd'hui** (bordure jaune) | aujourd'hui, à saisir après l'heure de « Demander la journée en cours » |
  | **À venir** | un jour futur |
  | **Congé** (violet) | un jour déclaré en congé |
  | **Férié** (gris) | non ouvert dans Atiméüs ; non cliquable quand il est vide |

- Les jours d'un mois verrouillé sont estompés ; ceux d'un autre mois le sont davantage.
- Infobulle d'un carré : « lun. 14 · en retard · mois verrouillé · 2 projets ».
- Un clic ouvre l'éditeur de jour.

### Sélecteur de mois et légende

- **Sélecteur de mois** : l'année avec des flèches précédent / suivant (pas d'années futures) et les 12 mois. Le mois
  affiché est plein, le mois en cours a une bordure jaune, les mois futurs sont désactivés.
- **Légende** : une pastille de couleur par état, plus **Mois verrouillé**, et une note avec les heures de « Demander
  la journée en cours » et de « Mise à jour automatique ».

![Sélecteur de mois et carte de légende](images/timesheet-picker-legend.png)

### L'éditeur de jour

- **En-tête** : la date (« lundi 14 décembre »), des flèches jour précédent / suivant, une pastille d'état (**à
  saisir**, **incomplet**, **déclaré**, **non enregistré**, **actualisation…**, **férié**, ou un cadenas avec **mois
  clôturé**), le total du jour (« 0,75 / 1 j », rouge au-delà d'un jour, infobulle « Reste 0,25 j à saisir ») et une
  pastille **Échap**.
- **Bandeau de la semaine** : les cinq jours de la semaine avec une barre de couleur pour leur état (aujourd'hui en
  jaune ; infobulle « Modifié, pas encore enregistré » sur les jours modifiés), et un lien « Prochain à saisir : mar.
  15 » pour sauter au prochain jour à remplir.
- **Lignes de projet**, une carte chacune :
  - une liste déroulante de projets groupés par projet et catégorie d'activité, avec une coche sur le projet actuel ;
  - la quantité : **¼ ½ ¾ 1 j** (plus la valeur existante si Atiméüs en contient une autre) ;
  - un bouton de suppression (x) ;
  - une zone de commentaire, avec le texte indicatif « Ce qui a été fait (facultatif) », qui grandit jusqu'à 6 lignes.
- **Commentaire proposé** : sous un projet lié à un espace qui a eu des commits ce jour-là, une zone avec des étincelles :
  - « Proposition · 5 commits » avec le texte que Claude a rédigé à partir des messages de commit, et **Utiliser**
    (commentaire vide) ou **Remplacer** (commentaire existant) ;
  - « Proposition utilisée · 5 commits » quand le commentaire est la proposition, avec **Refaire** pour en demander une
    autre ;
  - **Proposer un commentaire** / **Refaire une suggestion** demande un nouveau commentaire à Claude (**Rédaction…**
    en attendant) ;
  - les indications « Aucune suggestion encore : elle sera rédigée à partir des commits. » ou « Un commentaire existe
    déjà : une nouvelle suggestion peut être rédigée à partir des commits. » ; « aucun commit ce jour-là » quand il n'y
    a rien sur quoi s'appuyer.
- **Préremplissage d'une journée vide** : le brouillon du jour s'il existe ; sinon une ligne par projet lié ayant des
  commits ce jour-là, la journée répartie selon leur nombre de commits en quarts de journée, avec leurs propositions
  comme commentaires ; sinon le projet par défaut pour une journée.
- **Ajouter un projet** (bouton en pointillés) ajoute une ligne.
- **Raccourcis** : **Journée complète** (une journée sur le projet par défaut, infobulle « Journée sur Acme Platform ·
  Development »), **Copier lun. 14** (le dernier jour avec des saisies), **Congé** (une journée de congé payé).
- **Jours en lecture seule** : dans un mois verrouillé, les lignes montrent leur projet, « 1 j » et leur commentaire (ou
  « Sans commentaire »), ou « Rien de déclaré ce jour-là. ». Un jour férié dit « Jour férié : rien à déclarer, sauf
  exception. ». Un jour ouvert et vide dit « Rien de déclaré. Partir d'un raccourci ou ajouter un projet. »
- **Pied** : la note à gauche indique l'état actuel : « Reste 0,25 j à saisir », **Journée complète** (vert),
  « 0,25 j en trop » (rouge), « Modifié, pas encore enregistré · ⌘ Entrée », « Choisir un projet pour chaque
  ligne. », « Plus d'une journée : baisser une quantité. », **Enregistrement…**, **Enregistré**, **Rien à changer**,
  ou « Erreur : … ». Boutons :
  - **Tout supprimer** (texte rouge) : supprime toutes les lignes ; sur un jour enregistré, il devient **Confirmer la
    suppression** ;
  - **Annuler** (quand quelque chose a changé) : retour à ce qui est enregistré ;
  - **Enregistrer** (bouton principal) : désactivé tant que rien n'a changé ou qu'une ligne n'est pas valide.
- Les modifications sont gardées jour par jour pendant la navigation entre les jours ; chaque jour s'enregistre
  séparément.
- L'enregistrement s'exécute dans le panneau : fermer l'éditeur ne l'annule pas. Après un enregistrement, le panneau
  relit Atiméüs.

Clavier :

| Touche | Action |
|--------|--------|
| Échap | ferme une liste déroulante ouverte, puis l'éditeur |
| ⌘ Entrée (macOS), Ctrl+Entrée (Windows, Linux) | enregistrer, ou confirmer la suppression |
| Alt + Gauche / Alt + Droite | jour précédent / suivant |

![Éditeur de jour avec deux projets, des commentaires proposés et des modifications non enregistrées](images/timesheet-editor.png)

### Rappel

Après la mise à jour automatique du soir, quand il reste des jours à déclarer et que le rappel est actif, Herdr affiche
une notification pendant 15 secondes : **Temps à saisir**, « 2 jours à déclarer dans Atiméüs ».

### Quand le panneau lit Atiméüs

- Au démarrage, s'il n'y a pas de données pour aujourd'hui, et chaque jour à l'heure de la **Mise à jour automatique**
  (un essai par jour).
- Chaque ordinateur lit Atiméüs lui-même et garde son propre cache dans `~/.local/state/herdr/`, relu toutes les 10
  minutes.
- Au clic sur **Actualiser**, et après chaque enregistrement.
- Avant chaque lecture, le panneau collecte les commits dont l'auteur est le `user.name` de git dans les espaces liés,
  à partir d'une semaine avant le début du mois. Les messages de commit ne sont envoyés à Claude que pour rédiger les
  commentaires.
- Les commentaires proposés sont rédigés sur la machine de l'espace lié à chaque projet, dans le dossier de cet espace, par
  son `claude` (modèle Haiku, sans outil ni serveur MCP) ; un espace sur cet ordinateur utilise le compte choisi dans les
  réglages. Si cette machine est injoignable ou que son `claude` est déconnecté, seule la proposition manque : lire et
  enregistrer Atiméüs n'en dépendent jamais.
- Les anciennes données restent affichées pendant la lecture.

## Réglages

Ils s'ouvrent avec l'engrenage de l'en-tête. La fenêtre **Temps** a trois sections, **Agent**, **Horaires** et
**Projets et espaces**, chaque commande à droite. La ligne sous le titre dit combien de projets attendent un espace, sinon
« Mise à jour automatique à 17:15 », et « Appliqué, déjà actif » quelques secondes après un changement. Chaque
changement est enregistré aussitôt ; fermer la fenêtre après un changement de lien actualise le panneau. **Échap**
ou le × ferme la fenêtre ; il n'y a pas de bouton Fermer.

| Réglage | Effet | Par défaut |
|---------|-------|------------|
| **Agent** | « Appelle Atiméüs depuis cet ordinateur » : l'agent et, s'il y en a plusieurs, le compte Claude Code. | Claude Code, le premier compte qui atteint Atiméüs |
| **Mise à jour automatique** | « Chaque jour à cette heure, le panneau relit Atiméüs. » Utiliser − / + (par pas de 15 min) ou taper 17:30, 17h30 ou 1730. | 17:15 |
| **Demander la journée en cours** | « Avant cette heure, aujourd'hui n'est pas compté comme à saisir. » | 17:15 |
| **Notification de rappel** | « Après la mise à jour automatique, s'il reste des jours à saisir. » | activée |
| **Projets et espaces** | Par projet : saisie **Automatique** ou **Manuelle**, et l'espace lié. | Automatique, sans espace |

**Agent**, le compte Claude Code qui appelle Atiméüs :

- **Agent** : les agents installés sur cet ordinateur (Claude Code, OpenCode, Codex, Gemini CLI). Seul Claude Code peut
  être choisi, puisque Atimeus est un connecteur claude.ai ; les autres sont grisés, avec l'infobulle « Atiméüs non
  disponible pour cet agent ».
- Une rangée par compte Claude Code, sous l'agent : `~/.claude` (marqué **par défaut**), chaque dossier `~/.claude-*`
  qui a son propre `.claude.json`, et chaque dossier qu'un profil shell ou `programs.json` donne à `CLAUDE_CONFIG_DIR`.
  Chaque rangée montre l'organisation, le dossier et l'état : **Atiméüs prêt** (vert), **À reconnecter** (ambre, avec
  **Ouvrir claude.ai** sur le compte choisi), **Sans Atiméüs**, **Déconnecté** (rouge, avec **Se connecter**, qui ouvre
  un terminal lançant `claude auth login` pour ce compte) ou **À vérifier**. Avec plusieurs comptes, un clic sur une
  rangée la choisit (bouton radio, rangée surlignée). Sous la liste, le problème du compte choisi en entier, par exemple
  « Connecteur Atiméüs à reconnecter sur claude.ai (Paramètres › Connecteurs) ».
- Ouverture rapide : les dernières réponses s'affichent tout de suite (`~/.local/state/herdr/timesheet-agent.json`),
  l'état de connexion de chaque compte suit en une fraction de seconde, et seul le connecteur du compte choisi est
  interrogé (`claude mcp list`, jusqu'à une dizaine de secondes), sauf si Atiméüs a répondu dans l'heure (un relevé
  réussi compte). L'en-tête de la section dit « vérification… » ou « vérifié il y a 3 min » ; la flèche circulaire
  (**Vérifier à nouveau**) relance la vérification. Sans Claude Code : « Claude Code introuvable sur cet ordinateur :
  l'installer, puis vérifier à nouveau ».
- Le choix est enregistré dans `~/.config/herdr-app/mods/timesheet/config.json` sous la forme
  `"agent": { "id": "claude", "configDir": "<dossier>" }` (sans `configDir` pour le compte par défaut). Sans choix, le
  premier compte qui atteint Atiméüs est gardé automatiquement.

**Projets et espaces**, une carte par projet Atiméüs :

- **Automatique** : les commits de l'espace lié préremplissent le commentaire du projet et répartissent la journée.
  **Espace :** affiche l'espace lié (nom, machine ; infobulle « machine · dossier » ; x pour le délier), et **Lier un
  espace** / **Changer** ouvre la liste des espaces Herdr (avec leur machine, ou « ce Mac »). Un espace déjà lié à un autre
  projet affiche « aussi Acme Platform » : ses commits compteront pour les deux projets.
- Automatique sans espace affiche une carte ambre, **Aucun espace lié** : « Saisie automatique sans espace : aucun commentaire ne pourra être
  prérempli. Lier un espace ou passer en saisie manuelle. »
- **Manuelle** : « Commentaire saisi à la main : aucun commit lu, aucun résumé généré. »
- Aucun projet listé : « Aucun projet : actualiser le panneau. »

![Réglages du temps : Claude Code et ses comptes, celui choisi avec Atiméüs prêt, les horaires, un projet lié et un manuel](images/timesheet-settings.png)

## Dépannage

- **Lecture d'Atiméüs…** pendant longtemps : la première lecture prend une à deux minutes (Claude demande à Atiméüs le
  mois et la liste des projets). Les lectures suivantes viennent du cache.
- **Une erreur en rouge sous la grille** : le message du backend. Les anciennes données restent visibles. Les messages
  du backend peuvent être en français quelle que soit la langue du setup. Cas courants :
  - rien ne s'affiche, ou le connecteur est refusé : reconnecter **Atimeus** sur claude.ai (Paramètres › Connecteurs). Un
    connecteur ajouté deux fois dans l'organisation est aussi refusé : en garder un.
  - `claude` introuvable : installer Claude Code sur cet ordinateur, s'y connecter, puis vérifier à nouveau dans
    **Réglages › Agent**.
- **Connexion Claude expirée** (avec une pastille **Se reconnecter**) : la pastille ouvre un terminal lançant
  `claude auth login` pour le compte choisi dans les réglages. Se connecter, puis cliquer sur **Actualiser**.
- **Pas d'Atiméüs pour ce compte** (Réglages › Agent) : l'organisation du compte n'a pas le connecteur Atimeus. Choisir
  le compte de l'organisation qui l'a, ou connecter Atimeus sur claude.ai avec ce compte.
- **Connecteur Atiméüs à reconnecter** (Réglages › Agent) : le connecteur doit être reconnecté sur claude.ai
  (**Paramètres › Connecteurs**). Cliquer ensuite sur la flèche circulaire (**Vérifier à nouveau**).
- **Projet sans espace** : un projet en mode Automatique n'a pas d'espace lié. Cliquer sur **Régler**, puis lier un
  espace ou passer le projet en saisie **Manuelle**.
- **Aucune suggestion** : l'espace lié au projet n'avait aucun commit ce jour-là sous le `user.name` de git, ou le
  dossier de l'espace n'est pas un dépôt git. Vérifier `git config user.name` dans ce dépôt. La machine de l'espace peut aussi
  être injoignable, ou son `claude` déconnecté : **Proposer un commentaire** dans l'éditeur de jour dit alors pourquoi.
  S'y reconnecter avec `claude auth login` dans un de ses terminaux.
- **Le raccourci Congé ne fait rien** : il faut une activité de congé payé dans les projets Atiméüs.
- **Un jour ne peut pas être modifié** : son mois est complété, validé ou clôturé dans Atiméüs (icône de cadenas).
- Fichiers sur cet ordinateur, dans `~/.local/state/herdr/` : `atimeus-YYYY-MM.json` (le cache du mois), `tasks.json`
  (les projets Atiméüs), `temps-drafts.json` (les jours préremplis pas encore enregistrés), `temps-journal.jsonl` (chaque
  modification faite par Claude), `temps-backup-<jour>.json` (les saisies du jour avant un enregistrement),
  `temps-propositions-projets.json` (les commentaires proposés).

<!-- IMAGES:
timesheet-panel.png: the Timesheet panel in the right column, December, green "Up to date · 19/24 d declared over 5 weeks" banner, 5 week rows with mostly "declared" squares, one leave day (violet), one public holiday (grey), today with the yellow border, week totals with green checks. Fictive data only.
timesheet-banners.png: four crops stacked: "2 days to catch up · Mon 21, Tue 22 · + today" with Enter chip (red squares visible in the grid crop), "Today to enter · Click to enter the day", "2 comments to add · Tue 15, Wed 16" (amber, Complete), "Project without a space" warning with Set up chip (text cut off).
timesheet-picker-legend.png: side by side: the month picker open (year with arrows, current month yellow border, future months disabled) and the legend card (swatches for every state, Month locked, note with 17:15 times).
timesheet-editor.png: day editor on a day prefilled with two projects split ½ + ½, each with a suggestion box ("Suggestion · 5 commits" with Redo and Use, "Suggestion used · 2 commits" with Redo), week strip with "Next to enter", shortcuts, footer "Changed, not saved yet · ⌘ Enter" with Delete all, Cancel and Save. Commit-based text is fictive.
timesheet-settings.png: Timesheet settings, 640 × 720, top of the scroll: header "Timesheet" / "1 project needs a space", Agent section (header "checked 1 min ago" + re-check icon; Agent: Claude Code; account rows: "Acme · default ~/.claude" selected with green "Atiméüs ready", "Personal ~/.claude-personal" with "Not checked"), Schedule (Automatic update 17:15, Ask for the current day 17:15 with − / +, Reminder notification switch on), Projects and spaces with "Acme storefront · Development" Automatic linked to acme-web and "Billing API · Development" Manual (the third card, Automatic without space, is below the fold). Footer Esc to close only. Fictive accounts (Acme, Personal).
-->
