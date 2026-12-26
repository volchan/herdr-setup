# Revive

[English](revive.md)

Revive retient quelle session d'agent de code tourne dans quel terminal Herdr et la ramène après un redémarrage de la
machine ou de herdr-core : le nouveau shell du terminal reprend la même session tout seul. Sa fenêtre liste les
sessions qui ont besoin d'une action, reprend les sessions perdues, dérive une session en cours ou arrêtée dans un
nouveau pane ou un nouvel onglet (ou, pour Codex, dans un worktree Git séparé), garde des instantanés nommés d'un
groupe de sessions et envoie un message à tous les agents avant un redémarrage. Ses réglages (installation, messages
de redémarrage, version) sont une section de la [fenêtre Volchan's Herd](volchan-herd.fr.md).

![La fenêtre Revive](images/revive-window.png)

## Où le trouver

- **Cmd+Maj+R** sous macOS, **Ctrl+Maj+R** sous Windows et Linux : ouvre la fenêtre Revive.
- Le bouton **Revive** au pied du rail ([islands](islands.fr.md)), affiché quand Revive est installé. Son icône, une
  flèche qui revient autour d'une horloge, est celle de Revive.
- Ses réglages : la section **Revive** de la fenêtre Volchan's Herd, **Revive settings** dans la palette de commandes
  (le titre de l'entrée est en anglais, « réglages de Revive » la trouve aussi), ou **M** et le bouton Réglages de la
  fenêtre Revive.
- Mod optionnel : à installer depuis la [fenêtre Volchan's Herd](volchan-herd.fr.md) (**Revive**).

La reprise elle-même se fait en arrière-plan, même quand la fenêtre est fermée. **Échap** revient à la vue
précédente, ou ferme la fenêtre.

## Prérequis

- Node.js 22 ou plus récent dans le `PATH` (le moteur de Revive est un script Node).
- herdr-core (`hc`), installé avec Herdr.
- Un shell auquel Revive peut ajouter un court bloc de démarrage, pour qu'un nouveau shell puisse reprendre sa
  session : zsh ou bash sous macOS et Linux, PowerShell 7 ou Windows PowerShell 5.1 sous Windows. Sous WSL, le shell
  et les agents Linux de la distribution.
- Un des agents pris en charge :

  | Agents | Reprise | Dérivation | Retenir une session déjà lancée |
  |--------|:-------:|:----------:|:-------------------------------:|
  | Claude Code, Codex, Grok CLI | Oui | Oui | Oui |
  | Droid, Pi, oh-my-pi | Oui | Oui | Non |
  | Antigravity CLI, Copilot CLI, Cursor, Muse, OpenCode | Oui | Non | Non |

  Tous les agents sauf Claude Code sont indiqués comme expérimentaux par le projet d'origine. Muse n'est pas pris en
  charge sous Windows. Gemini n'est pas pris en charge.
- Cet ordinateur uniquement : les sessions des espaces distants ne sont pas encore gérées.

## Origine et modifications du setup

Revive vient de [github.com/dmazlum/herdr-revive](https://github.com/dmazlum/herdr-revive). Le setup en embarque une
copie de la version 0.20.0 avec ses textes en français et en anglais (ils suivent la langue du setup), y compris les
messages écrits par le moteur de Revive (erreurs, raison pour laquelle une session ne peut pas être retenue ou
restaurée) ; un nouveau message du moteur reste en anglais jusqu'à la fusion suivante. La liste **Autres sessions**
repose aussi sur le verre de la fenêtre, comme les autres blocs, au lieu d'un gris plus clair. Le setup propose
Revive comme mod optionnel et lie **Cmd+Maj+R** à son ouverture (**Ctrl+Maj+R** sous Windows et Linux).

Le setup sort aussi les réglages de Revive de sa fenêtre, dans une page Revive de la fenêtre Volchan's Herd : la
vérification de l'installation et **Installer**, les messages d'après et d'avant redémarrage, et la version (voir
[Réglages de Revive](#réglages-de-revive)). La fenêtre garde les sessions et les actions sur elles, dont **Prévenir
les agents**, qui demande maintenant une confirmation montrant le message et les agents touchés. Le bandeau
« nouvelle version » de Revive, dont la consigne faisait remplacer tout le dossier par un agent (et effaçait les
modifications du setup), est retiré : les nouvelles versions de Revive arrivent avec les
[mises à jour](volchan-herd.fr.md#mises-à-jour) du setup comme les autres mods externes, fusionnées avec les
modifications du setup sur l'ordinateur qui publie ([Mises à jour des mods](mod-updates.fr.md)).

## Fonctionnalités

### Première utilisation : Installer

Le pied de la fenêtre indique si Revive est prêt :

- **Prêt** (coche verte), puis le nombre d'agents configurés et les shells, par exemple « 3 agents · zsh »
  (l'infobulle les nomme) ;
- **À compléter** (ambre) avec ce qui manque, par exemple « hooks Claude Code manquants · bloc du shell manquant »
  (« extension … manquante » pour Pi et oh-my-pi, « plugin … manquant » pour Muse et OpenCode), et un bouton
  **Installer** (**Installation…**). Il configure chaque agent qui semble installé : hooks pour Claude Code, Codex,
  Droid, Cursor, Copilot CLI, Antigravity CLI et Grok, extensions pour Pi et oh-my-pi, plugins pour Muse et OpenCode,
  et le bloc de démarrage de zsh, bash ou PowerShell. Une notification le confirme : « Installé. Les nouvelles
  sessions d'agents sont désormais retenues. »

Le pied de la fenêtre contient aussi **Prévenir les agents** (**P**, voir [Prévenir les
agents](#prévenir-les-agents)) et **Actualiser** (**R**). Ensuite, une session est retenue dès son premier message.
La même vérification, agent par agent, avec son propre **Installer**, se trouve dans la section [Réglages de
Revive](#réglages-de-revive).

![Installation à compléter](images/revive-setup.png)

### En-tête et bandeaux

- **Revive**, la version et un résumé comme « 3 en cours · 2 à reprendre », avec **Reprise** et **Instantanés** à
  droite, un bouton Réglages (**M** : « Réglages de Revive dans Volchan's Herd ») et un bouton de fermeture.
- **Sessions revenues** (vert) : « 2 sessions sont revenues », il y a combien de temps et où (« Claude Code dans
  billing-api · webhook retries, Claude Code dans infra · autoscaling review »), avec **Masquer**. Affiché pour les
  sessions reprises dans les 15 dernières minutes, après un redémarrage de la machine ou de herdr-core, ou un
  **Reprendre**.

### Terminal actif

Une carte pour le terminal qui avait le focus à l'ouverture de la fenêtre : l'icône et le nom de l'agent,
l'identifiant court de la session, le dossier, les options reprises sous forme de petites pastilles (par exemple
`--model opus`) et un état :

| État | Signification | Boutons |
|------|---------------|---------|
| **En cours** (vert) | La session tourne ici | **Dériver à droite** (**F**), **En dessous** (**D**), **Nouvel onglet** (**T**) : un nouveau terminal démarre une dérivation de cette session, dans le même dossier. Pour Codex, aussi **Dériver dans un worktree** (**W**) |
| **Perdue au redémarrage** (ambre) | Le terminal est revenu sans sa session | **Reprendre** (**Entrée**), et les boutons de dérivation quand Revive peut vérifier la conversation sur cet ordinateur |
| **Interrompue** (ambre) | La session s'est arrêtée sans se terminer | Comme ci-dessus |
| **Échec de la reprise** (rouge) | La reprise automatique n'a pas fonctionné | Comme ci-dessus |

![Une session perdue à cause d'un redémarrage](images/revive-lost.png)

- Une dérivation a son propre historique de conversation, mais travaille sur les mêmes fichiers (« Dériver ouvre une
  conversation séparée dans le même dossier. Les modifications de fichiers sont partagées. »). Une session arrêtée peut
  être dérivée quand son dossier est sûr et que ses données de session locales sont trouvées ; pas pour Grok, qui ne
  se dérive qu'en cours.
- Une session Claude Code, Codex ou Grok lancée avant l'installation de Revive affiche **Retenir**
  (**Mémorisation…**). Une session Codex en cours trouvée par Herdr Core est marquée « Herdr Core ».
- Un agent dont Revive ne sait pas encore identifier la conversation affiche **Non enregistrée** avec la marche à
  suivre (pour Copilot CLI et Antigravity CLI : « Envoyer un premier message pour enregistrer la session, puis
  actualiser. »).
- La dérivation est désactivée quand la session n'a pas encore de message (« Lui envoyer un message d'abord ») et
  pour les agents qui ne savent pas dériver (Antigravity CLI, Copilot CLI, Cursor, Muse, OpenCode).
- Une session lancée avec un autre dossier de configuration (`CLAUDE_CONFIG_DIR`, `CODEX_HOME`…) affiche la commande
  à exécuter à la main dans un shell, avec **Copier la commande** (syntaxe PowerShell sous Windows). Avec des
  [règles de compte Claude par dossier](../README.fr.md#compte-par-dossier), une session Claude Code sur le compte de
  son dossier revient d'elle-même après un redémarrage (le shell règle le compte avant que Revive tape la ligne de
  reprise) ; le bouton **Reprendre** affiche toujours la commande pour elle.
- Une session dont le dossier est absent, appartient à un autre compte ou est modifiable par d'autres n'est pas
  reprise (la carte dit pourquoi).
- Autres cartes : **Aucun agent dans ce terminal** (« En lancer un ici : Revive le retient dès son premier
  message. »), **Le terminal actif est sur une autre machine** (« Revive ne fonctionne que sur cet ordinateur pour
  le moment. »), **Recherche…**.

### À reprendre, Autres sessions

- **À REPRENDRE** (avec un compteur, cadre ambre) : sessions perdues, interrompues ou en échec. Chaque ligne indique
  l'agent, l'identifiant court, où elle tournait (« billing-api · 1 »), son état, un interrupteur **Auto** et un
  bouton **Reprendre**.
- **AUTRES SESSIONS** (avec un compteur) : les autres, par exemple « infra · autoscaling review · reprise il y a
  12 min », avec leur interrupteur **Auto**.
- **Auto** active ou désactive la reprise automatique pour ce terminal. Les lignes oh-my-pi ont aussi **Poursuivre** :
  la session reprise continue son tour inachevé, et peut relancer ses outils.
- Les sessions que Revive ne connaît pas encore affichent « non retenue » (ou « Herdr Core ») et, si possible,
  **Retenir**.
- Cliquer sur une ligne ferme la fenêtre et passe à ce terminal.

### Reprise

**Reprise** dans l'en-tête ouvre le tableau de reprise : toutes les sessions retenues sur cet ordinateur, par groupe,
avec un bouton de filtre par groupe et son compteur (**Toutes**, **À reprendre**, **En échec**, **Introuvables**,
**En cours**, **Enregistrées**).

![Le tableau de reprise](images/revive-recovery.png)

- Chaque ligne indique l'agent, l'identifiant court, le terminal, où elle tournait et son dossier, puis la raison dans
  la couleur du groupe (« Terminal redémarré », « Agent interrompu », « Le dossier de travail est absent. », « Active
  dans ce terminal »).
- **Afficher** ferme la fenêtre et passe au terminal. **Reprendre** (à reprendre), **Réessayer** (en échec) et
  **Oublier** (introuvable : le dossier ou les données de session ont disparu) agissent sur une ligne.
- Quand un groupe a plusieurs lignes, un bouton comme **Reprendre 2…** les liste d'abord et demande confirmation
  (« Reprendre 2 sessions ? »). **Oublier** demande toujours : seul l'enregistrement de Revive est retiré, terminaux,
  conversations et instantanés restent.
- **Enregistrées** : un enregistrement gardé pour un terminal où Herdr Core voit maintenant une autre session Codex.
- **Retour** revient à la vue principale, **Actualiser** (**R**) relit la liste.

### Instantanés

**Instantanés** dans l'en-tête garde un groupe de sessions sous un nom, pour les rouvrir plus tard dans de nouveaux
onglets, par exemple avant de fermer des terminaux ou de changer de tâche. Les instantanés sont enregistrés sur cet
ordinateur uniquement ; les conversations restent chez chaque agent.

![La liste des instantanés](images/revive-snapshots.png)

- La liste indique le nom de chaque instantané, sa date et son nombre de sessions, avec **Voir** et une corbeille
  (**Supprimer** après confirmation : « Supprimer cet instantané ? Les sessions restent intactes. »).
- **Nouvel instantané** : un nom (1 à 80 caractères), les sessions actuelles qui seront enregistrées, et
  **Enregistrer l'instantané**.
- **Voir** ouvre un instantané : chaque session avec son agent, son identifiant court, son espace, son terminal, sa
  branche Git, son modèle et son dossier, et un état (**À vérifier** avant une restauration).

![Un instantané ouvert](images/revive-snapshot.png)

- **Restaurer l'instantané** demande à Herdr un nouvel onglet par session, dans son dossier enregistré. Chaque ligne
  dit ensuite ce qui s'est passé : **Ouverture demandée**, **En cours** (déjà ouverte ailleurs, ignorée), **Ignorée**
  avec la raison (dossier absent ou peu sûr, données de session locales indisponibles, CLI de l'agent
  indisponible…), ou **Échec**. Une demande encore en attente peut être effacée avec **Effacer la demande en
  attente**, seulement si l'agent n'a pas démarré.
- Depuis un espace distant, la restauration est désactivée (« Passer sur un espace local pour restaurer. »).

### Dériver dans un worktree Git

Pour une session Codex en cours, **Dériver dans un worktree** (**W**) poursuit la conversation dans une copie de
travail Git séparée, sur une nouvelle branche : les modifications de la dérivation ne touchent pas le dossier
d'origine. Revive vérifie d'abord la version de Codex ; les autres agents ne le proposent pas encore.

![Dériver dans un worktree](images/revive-worktree.png)

- L'aperçu montre la branche actuelle, le commit `HEAD`, le dossier et les modifications indexées, non indexées et
  non suivies (**Modifications locales** ou **Propre**) : la dérivation part de `HEAD`, les modifications locales
  restent dans le dossier source.
- **NOUVELLE BRANCHE** : le nom proposé, modifiable. **DESTINATION** : un nouveau dossier à côté du dépôt.
- **Créer et dériver** crée la branche et le worktree, puis y ouvre Codex dans un nouvel onglet. Deux notifications
  suivent : le worktree créé, puis si la dérivation a été vérifiée.
- De retour sur le même terminal, **Vérifier la session du worktree** montre la branche, le chemin et le résultat
  enregistrés, même après une interruption.

### Prévenir les agents

**Prévenir les agents** (**P**, dans le pied de la fenêtre) saisit le message d'avant redémarrage dans chaque agent en
cours sur cet ordinateur, comme au clavier. Une confirmation au-dessus du pied le montre d'abord : « Envoyer ce
message à 3 agents en cours ? », le message tel qu'il sera saisi et les agents touchés (« Claude Code dans acme-web ·
wishlist, … »), avec **Annuler** (**Échap**) et **Envoyer** ; ouvrir **Instantanés** ou **Reprise** la ferme aussi.
Les agents en attente d'une réponse sont ignorés. Le résultat liste les agents atteints, et ceux qui ne l'ont pas été
avec la raison. Le message lui-même s'écrit dans la section [Réglages de Revive](#réglages-de-revive).

![Prévenir les agents](images/revive-warn.png)

### Réglages de Revive

Les réglages sont une page de la [fenêtre Volchan's Herd](volchan-herd.fr.md#revive) : **Réglages** sur la ligne de Revive
dans sa section Mods, **Revive settings** dans la palette de commandes, ou **M** et le bouton Réglages ici l'ouvrent
(cette fenêtre se ferme). La page indique **Prêt, déjà actif** ou **Installation à compléter**, et contient :

- **AGENTS ET SHELL** : chaque agent trouvé par Revive avec « Hooks en place », « Extension en place » ou « Plugin en
  place » (ou manquant, en ambre), les shells avec « Bloc de démarrage en place », et **Installer** tant que quelque
  chose manque (« Met en place ce qui manque, sans redémarrer Herdr »).
- **APRÈS UN REDÉMARRAGE** : **Envoyer un message après un redémarrage** (désactivé par défaut) et son texte. Envoyé
  seulement lors d'une reprise automatique après un redémarrage de la machine (pas un redémarrage de herdr-core, pas
  un **Reprendre** dans la fenêtre), comme premier message de Claude Code, Codex, Cursor et Antigravity CLI.
- **AVANT UN REDÉMARRAGE** : le texte qu'envoie **Prévenir les agents**.
- Chaque texte est enregistré pendant la saisie, et **Rétablir** remet le texte d'origine.

![Réglages de Revive dans Volchan's Herd](images/volchan-herd-revive.png)

### État vide

**Aucune session pour l'instant** : « Lancer un agent dans un terminal local et envoyer un message. Les sessions
apparaîtront ici pour être reprises, dérivées ou gardées en instantané. », avec les agents installés ici.

### Clavier

**Échap** revenir ou fermer · **R** actualiser · **Entrée** reprendre · **F** / **D** / **T** dériver à droite, en
dessous, dans un nouvel onglet · **W** dériver dans un worktree (Codex) · **P** prévenir les agents · **M** réglages
de Revive (dans Volchan's Herd). La fenêtre s'actualise toutes les 4 secondes tant qu'elle est ouverte.

## Réglages

- **Auto** par terminal, et **Poursuivre** pour oh-my-pi, dans la fenêtre.
- L'installation et les messages de redémarrage dans la section [Réglages de Revive](#réglages-de-revive) de
  Volchan's Herd.
- `REVIVE_AUTO=0` dans l'environnement désactive la reprise automatique partout.
- Les messages de redémarrage sont gardés dans `~/.local/state/herdr-revive/messages.json` (seulement ce qui diffère
  des textes par défaut) ; les instantanés dans le même dossier `herdr-revive`.

## Dépannage

- **« À compléter »** : cliquer sur **Installer** (dans le pied de la fenêtre ou dans la section Réglages de Revive).
  Recommencer après l'installation d'un nouvel agent.
- **« Impossible de lancer Revive »** (note rouge) : Node.js n'est pas installé ou absent du `PATH` que Herdr voit.
  Installer Node.js 22 ou plus récent et redémarrer le terminal.
- **Une session ne revient pas après un redémarrage** : elle doit avoir été retenue d'abord (il faut un message), le
  bloc du shell doit être installé (pied de fenêtre **Prêt**) et **Auto** doit être actif pour ce terminal. Utiliser
  **Reprendre** dans la fenêtre ou dans **Reprise**.
- **« Échec de la reprise »** : ouvrir la fenêtre et essayer **Reprendre**, ou **Réessayer** dans **Reprise** une fois
  le terminal prêt.
- **Boutons de dérivation désactivés sur une session arrêtée** : Revive n'a pas pu vérifier la conversation sur cet
  ordinateur (dossier déplacé, données de session absentes). Vérifier le dossier, puis **Actualiser**.
- **Rien pour un espace distant** : Revive ne fonctionne que sur cet ordinateur pour le moment.

<!-- IMAGES:
revive-window.png: the window with the green "2 sessions came back" strip, a focused Claude Code session Running (chips --model opus, buttons Fork right / Below / New tab), NEEDS ATTENTION with 2 sessions (Codex lost, Claude Code interrupted, Resume buttons), OTHER SESSIONS with 2 rows and Auto switches, footer "Ready 3 agents · zsh" with Warn the agents and Refresh, settings button in the header. Neutral folder and space names.
revive-setup.png: footer "Setup isn't complete" with "Claude Code hooks missing · shell block missing" and the Install button, and the green "2 sessions came back" strip under the header.
revive-lost.png: the focused terminal card, Codex "Lost to a restart", with Resume and the fork buttons of a stopped session.
revive-recovery.png: the recovery board: filters with counts, Recoverable (2, Resume 2…), Missing (OpenCode, Forget), Running.
revive-snapshots.png: the snapshot list with two snapshots and New snapshot.
revive-snapshot.png: the "Billing release" snapshot opened, three sessions Ready to check, Restore snapshot.
revive-worktree.png: Fork into Worktree for a Codex session: branch, HEAD, change counts, new branch, destination, Create and fork.
revive-warn.png: the Warn the agents confirmation above the footer: the before-reboot message, the 3 running agents, Cancel and Send.
volchan-herd-revive.png: the Revive settings page of the Volchan's Herd window (Mods highlighted) (sidebar on the left): agents and shell, after-reboot switch and text, before-reboot text.
-->
