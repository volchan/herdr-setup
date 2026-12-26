# Relectures

[English](reviews.md)

Plannotator est un outil de relecture pour les agents de code : un agent lui envoie un plan, un diff ou un document,
et attend dans son terminal qu'une personne approuve, refuse ou commente dans le navigateur. Avec plusieurs agents et
plusieurs machines, ces relectures passent facilement inaperçues. Le setup liste chaque relecture en attente, sur cet
ordinateur et sur chaque machine distante à laquelle Herdr est connecté, et marque l'espace auquel elle appartient.

Il fait partie de la base : rien à installer à part [Plannotator](https://github.com/backnotprop/plannotator) lui-même.

![Le bouton Relectures avec son compteur, et une tuile d'espace avec la marque violette de relecture](images/reviews-rail.png)

## Où le trouver

- **Bouton du rail** : un presse-papiers coché (libellé « 3 relectures en attente »), le premier bouton du pied du rail. Il n'apparaît que
  lorsqu'au moins une relecture attend. Il est violet, avec un compteur ; avec une seule relecture, son infobulle la
  nomme (« Plan : Ajouter l'export CSV, boutique, 4 min »). Il passe en ambre quand les seules relectures restantes
  appartiennent à des machines qui ne répondent plus.
- **Tuiles des espaces** : une marque violette en forme de presse-papiers sur la tuile, dans la ligne du tiroir et sur
  la carte de l'espace, à la place de la marque d'activité de l'agent, tant qu'une relecture attend dans cet espace ; la
  ligne indique **relecture en attente**. Un agent bloqué (marque rouge) reste prioritaire.

Un clic sur le bouton ouvre la liste dans une fenêtre au-dessus de l'application. Rien ne s'affiche quand aucune relecture n'attend.

## La liste

![La liste des relectures : un plan à approuver, une revue de code qui attend un retour, et une relecture sur une machine qui ne répond plus](images/reviews-popup.png)

Une ligne par relecture, celle qui attend depuis le plus longtemps en premier (les lignes des machines qui ne
répondent plus à la fin) :

- une icône selon son type : une page pour un plan, deux branches pour une revue de code, une bulle pour une
  annotation, une cible pour un objectif ;
- son titre : « Plan : <premier titre du plan> », « Revue de code : <dépôt ou pull request> », « Annoter <fichier> » ;
  le survol affiche le titre complet et l'heure de début ;
- l'espace auquel elle appartient, la machine (**Cette machine** ou le nom de la machine) et l'agent (par exemple
  « Claude Code », avec « plan v2 » quand le plan a été révisé) ;
- depuis combien de temps elle attend (actualisé toutes les 30 secondes) ;
- **Approuver ou refuser** (violet) quand l'agent attend une décision (plans, objectifs, et relectures lancées avec
  `--gate`), **Retour attendu** sinon ;
- un bouton terminal qui affiche le terminal de l'agent.

Cliquer sur une ligne (ou la choisir avec les flèches puis **Entrée**) ouvre la relecture dans le navigateur choisi
pour son dossier dans [Volchan's Herd › Règles par dossier](volchan-herd.fr.md#règles-par-dossier), pour le type **Plannotator**. Une
relecture sur une machine distante s'ouvre par le port que le bloc [Ports redirigés](port-forward.fr.md) redirige
ici ; tant que ce port n'est pas redirigé, la ligne est grisée, avec « Port 52114 de nas pas encore redirigé ici : voir
Ports ». **Échap** ou le bouton de fermeture (en haut à droite) la ferme.

### Machines qui ne répondent plus

Les lignes d'une machine qui ne répond plus restent, grisées, avec « injoignable depuis 3 min » en ambre : la liste
garde la dernière réponse et redemande toutes les 10 secondes. Elles ne peuvent pas être ouvertes tant que la machine
ne répond pas.

## Fonctionnement

- Une relecture en attente est un fichier dans `~/.plannotator/sessions` (un par processus Plannotator encore en
  cours). Le setup lit ce dossier sur cet ordinateur dès qu'il change, et sur chaque machine distante connectée
  toutes les 10 secondes par la connexion de Herdr (toutes les 60 secondes quand la fenêtre est cachée).
- Un fichier de session dont le processus est terminé, ou dont le numéro de processus appartient désormais à un autre
  programme (les numéros reviennent après un redémarrage), est ignoré.
- Chaque nouvelle relecture est lue une fois de plus : sa ligne de commande (`--gate`), le terminal d'où elle a été
  lancée, son dossier et le premier titre du plan (depuis la page de Plannotator). La consultation des archives
  (`plannotator archive`) n'est pas une relecture et n'est pas listée.
- Chaque relecture prend un port libre : le setup pose `PLANNOTATOR_PORT=0` dans chaque compte Claude Code et ajoute
  une ligne au `CLAUDE.md` du compte, pour que les agents lisent l'adresse d'une relecture dans son fichier de session
  au lieu de supposer un port (voir [Plusieurs comptes Claude Code](../README.fr.md#plusieurs-comptes-claude-code)).

## Prérequis

- [Plannotator](https://github.com/backnotprop/plannotator) sur les machines où tournent les agents.
- Sur les machines distantes : `sh`, `ps` et `curl` (Linux et macOS), ou PowerShell (Windows).

## Réglages

Aucun.

## Dépannage

- **Le bouton terminal est grisé** (« Terminal de l'agent introuvable ») : le terminal de l'agent est fermé, ou la
  relecture tourne sous Windows, où l'environnement d'un programme ne peut pas être lu : les relectures Windows sont
  rattachées à un espace par leur dossier seulement.
- **Une ligne n'a pas d'espace** : aucun espace n'est ouvert sur son dossier sur cette machine, et son terminal n'est pas
  un de ceux que Herdr affiche.
- **Une relecture distante reste grisée** : son port n'est pas encore redirigé. Le bloc Ports redirigés a besoin de
  `ssh` vers cette machine ; quand le même port est déjà utilisé ou réservé ici, la relecture s'ouvre sur un autre port libre.
- **Une relecture manque** : son processus Plannotator s'est terminé (le fichier de session part avec lui), ou la
  machine n'est pas connectée dans Herdr.
