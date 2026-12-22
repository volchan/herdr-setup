# Revive

[English](revive.md)

Revive retient quelle session d'agent de code tourne dans quel terminal Herdr et la ramène après un redémarrage de la
machine ou de herdr-core : le nouveau shell du terminal reprend la même session tout seul. Sa fenêtre liste les sessions
qui ont besoin d'une action, reprend les sessions perdues, dérive une session dans un nouveau pane, un nouvel onglet ou
un worktree Git, et enregistre des groupes de sessions à rouvrir plus tard.

![La fenêtre Revive](images/revive-window.png)

## Où le trouver

- **Cmd+Maj+R** sous macOS, **Ctrl+Maj+R** sous Windows et Linux : ouvre la fenêtre Revive.
- Mod optionnel : à installer depuis la [fenêtre Volchan's Herd](volchan-herd.fr.md) (**Revive**).

La reprise elle-même se fait en arrière-plan, même quand la fenêtre est fermée. **Échap**
ferme la fenêtre.

## Prérequis

- Node.js 22 ou plus récent dans le `PATH` (le moteur de Revive est un script Node).
- herdr-core (`hc`), installé avec Herdr.
- zsh ou bash sous macOS et Linux, PowerShell sous Windows : Revive ajoute un court bloc au fichier de démarrage du
  shell pour qu'un nouveau shell puisse reprendre sa session.
- Un des agents pris en charge : Claude Code, Codex, Grok, Droid, Pi, oh-my-pi, Antigravity, Copilot, Cursor, Muse ou
  OpenCode. Tous sauf Claude Code sont expérimentaux. Gemini n'est pas pris en charge.
- Cet ordinateur uniquement : les sessions des spaces distants ne sont pas encore gérées.

## Origine et modifications du setup

Revive vient de [github.com/dmazlum/herdr-revive](https://github.com/dmazlum/herdr-revive). Le setup en embarque une
copie de la version 0.20.0 avec une modification, ses textes en français et en anglais (ils suivent la langue du
setup), la propose comme mod optionnel et lie **Cmd+Maj+R** à son ouverture (**Ctrl+Maj+R** sous Windows et Linux).
Les messages écrits par le moteur de Revive (erreurs, raison pour laquelle une session ne peut pas être retenue)
sont traduits aussi ; une erreur brute de Git ou du système, ou un message ajouté par une version plus récente de
Revive, s'affiche telle quelle.

Les nouvelles versions de Revive apparaissent dans la fenêtre **Mises à jour** comme les autres mods externes
([mod-updates](mod-updates.fr.md)), qui les fusionne avec les modifications du setup. Donner plutôt à un agent la
consigne de mise à jour de Revive remplacerait tout le dossier et effacerait les traductions.

## Fonctionnalités

### Première utilisation : Installer

Le pied de la fenêtre indique si Revive est prêt :

- **Prêt** (vert) avec le nombre d'agents et les shells, par exemple « 3 agents · zsh » ;
- **À compléter** (ambre) avec ce qui manque, par exemple « hooks Claude Code manquants · bloc du shell manquant », et un
  bouton **Installer** (**Installation…**). Il ajoute les hooks, extensions ou plugins de Revive aux agents trouvés ici,
  et le bloc dans le fichier de démarrage du shell. Une notification le confirme : « Installé. Les nouvelles sessions
  d'agents sont désormais retenues. »

Ensuite, une session est retenue dès son premier message.

![À compléter](images/revive-setup.png)

### En-tête et bandeaux

- **Revive**, la version, le nombre de sessions en cours et à reprendre, **Reprise**, **Instantanés** et un bouton de
  fermeture.
- **Sessions revenues** (vert) : « 2 sessions sont revenues », il y a combien de temps et où (« Claude Code dans
  billing-api · webhook retries, Claude Code dans infra · autoscaling review »), avec **Masquer**. Affiché pour les
  sessions reprises dans les 15 dernières minutes.
- **Nouvelle version** (couleur d'accent) : « Revive v{new} est sorti », la version installée, une consigne (en
  anglais) à donner à un agent avec **Copier**, **Nouveautés**, **Plus tard** et **Ne plus vérifier**. Vérifié au plus
  une fois par jour.

### Terminal actif

Une carte pour le terminal qui avait le focus à l'ouverture de la fenêtre : l'icône et le nom de l'agent, l'identifiant court
de la session, le dossier, les options reprises sous forme de petites pastilles (par exemple `--model opus`) et un
état :

| État | Signification | Boutons |
|------|---------------|---------|
| **En cours** (vert) | La session tourne ici | **Dériver à droite** (**F**), **En dessous** (**D**), **Nouvel onglet** (**T**) : un nouveau terminal démarre une dérivation de cette session, dans le même dossier. **Dériver dans un worktree** (**W**) quand c'est possible |
| **Perdue au redémarrage** (ambre) | Le terminal est revenu sans sa session | **Reprendre** (**Entrée**), et les boutons de dérivation quand Revive peut vérifier la conversation |
| **Interrompue** (ambre) | La session s'est arrêtée sans se terminer | Comme ci-dessus |
| **Échec de la reprise** (rouge) | La reprise automatique n'a pas fonctionné | Comme ci-dessus |

![Une session perdue à cause d'un redémarrage](images/revive-lost.png)

- Une session Claude Code, Codex ou Grok lancée avant l'installation de Revive affiche **Retenir** (**Mémorisation…**).
- La dérivation est désactivée quand la session n'a pas encore de message (« Lui envoyer un message d'abord ») et
  pour les agents qui ne savent pas dériver (Antigravity, Copilot, Cursor, Muse, OpenCode).
- Une session lancée avec `CLAUDE_CONFIG_DIR` affiche la commande à exécuter à la main dans un shell, avec **Copier
  la commande**.
- Une session dont le dossier est absent, appartient à un autre compte ou est modifiable par d'autres n'est pas
  reprise (la carte dit pourquoi).
- Autres cartes : **Aucun agent dans ce terminal** (« En lancer un ici : Revive le retient dès son premier
  message. »), **Le terminal actif est sur une autre machine** (« Revive ne fonctionne que sur cet ordinateur pour
  le moment. »), **Recherche…**.

### Dériver dans un worktree

**Dériver dans un worktree** (**W**) poursuit une conversation Codex en cours dans une copie de travail Git séparée, sur
une nouvelle branche. La vue montre la branche et le commit source, les modifications locales (elles restent dans le
dossier source), le nom de branche à modifier et la destination ; **Créer et dériver** confirme. **Vérifier la session du
worktree** réaffiche le résultat plus tard. Seule la version de Codex que Revive a vérifiée (0.177.3) le permet.

### À reprendre, Autres sessions

- **À REPRENDRE** (avec un compteur) : sessions perdues, interrompues ou en échec. Chaque ligne indique l'agent,
  l'identifiant court, où elle tournait (« billing-api · 1 », ou « infra · autoscaling review · reprise il y a
  12 min » pour une session reprise), son état, un interrupteur **Auto** et un bouton **Reprendre**.
- **AUTRES SESSIONS** : les autres, avec leur interrupteur **Auto**.
- **Auto** active ou désactive la reprise automatique pour ce terminal.
- **Poursuivre** (oh-my-pi seulement) relance aussi un tour inachevé au retour de la session ; ses outils peuvent
  s'exécuter à nouveau.
- Les sessions que Revive ne connaît pas encore affichent « non retenue » et **Retenir**.
- Cliquer sur une ligne ferme la fenêtre et passe à ce terminal.

### Reprise

**Reprise** regroupe les sessions retenues de cet ordinateur : **À reprendre**, **En échec**, **Introuvables**, **En
cours** et **Enregistrées**. **Reprendre**, **Réessayer** et **Oublier** agissent sur une session ou tout un groupe ;
un groupe et **Oublier** demandent confirmation. **Oublier** retire seulement l'enregistrement de Revive : terminaux, conversations et instantanés
restent intacts.

### Instantanés

**Instantanés** enregistre les sessions actuelles sous un nom (**Nouvel instantané**, **Enregistrer l'instantané**) et les
rouvre plus tard dans de nouveaux onglets (**Voir**, **Restaurer l'instantané**), sauf celles qui tournent déjà. Les
instantanés restent sur cet ordinateur et ne contiennent pas le texte des conversations.

### Messages de redémarrage

**Messages de redémarrage** (**M**, dans le pied de fenêtre) contient deux textes à modifier :

- **AVANT UN REDÉMARRAGE** : **Envoyer à tous les agents** (**S**, deux fois) le saisit dans chaque agent en cours sur
  cet ordinateur, sauf ceux qui attendent une réponse.
- **APRÈS UN REDÉMARRAGE** : désactivé par défaut. Claude Code, Codex, Cursor et Antigravity le reçoivent comme premier
  message quand Revive les reprend tout seul après un redémarrage de la machine. Non envoyé sous
  Windows (PowerShell).

### État vide

**Aucune session pour l'instant** : « Lancer un agent dans un terminal local et envoyer un message. Les sessions
apparaîtront ici pour être reprises, dérivées ou gardées en instantané. », avec les agents installés ici.

### Clavier

**Échap** revenir ou fermer · **R** actualiser · **F** / **D** / **T** dériver à droite, en dessous, dans un nouvel
onglet · **W** dériver dans un worktree · **M** messages de redémarrage · **Entrée** reprendre. La fenêtre s'actualise toutes les 4 secondes tant qu'elle est ouverte.

## Réglages

- **Auto** par terminal, dans la fenêtre.
- `REVIVE_AUTO=0` dans l'environnement désactive la reprise automatique partout.

## Dépannage

- **« À compléter »** : cliquer sur **Installer**. Recommencer après l'installation d'un nouvel agent.
- **« Impossible de lancer Revive »** (note rouge) : Node.js n'est pas installé ou absent du `PATH` que Herdr voit. Installer
  Node.js et redémarrer le terminal.
- **Une session ne revient pas après un redémarrage** : elle doit avoir été retenue d'abord (il faut un message), le
  bloc du shell doit être installé (pied de fenêtre **Prêt**) et **Auto** doit être actif pour ce terminal. Les options
  qui lèvent les approbations ou le bac à sable ne sont pas reprises automatiquement. Utiliser
  **Reprendre** dans la fenêtre.
- **« Échec de la reprise »** : ouvrir la fenêtre et essayer **Reprendre**, ou **Copier la commande** quand il
  s'affiche, et la lancer dans un shell où ce que demande la carte est défini.
- **Rien pour un space distant** : Revive ne fonctionne que sur cet ordinateur pour le moment.

<!-- IMAGES:
revive-window.png: the window with the green "2 sessions came back" strip,  a focused Claude Code session Running (chips --model opus, buttons Fork right / Below / New tab), NEEDS ATTENTION with 2 lost sessions (Claude Code and Codex, Resume buttons), OTHER SESSIONS with 2 rows and Auto switches, footer "Ready 2 agents · zsh". Neutral folder and space names.
revive-setup.png: footer "Setup isn't complete" with "Claude Code hooks missing · shell block missing" and the Install button, and the green "2 sessions came back" strip under the header.
revive-lost.png: the focused terminal card "Lost to a restart" with the Resume button.
-->
