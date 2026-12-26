# Nettoyage des branches

[English](branch-cleanup.md)

Une fenêtre qui supprime en une fois ce dont un dépôt n'a plus besoin : ses autres worktrees, ses branches locales déjà
fusionnées dans la branche par défaut, et celles dont la branche distante a été supprimée (souvent après la fusion d'une
pull request). Ce qui est sûr est coché d'office ; ce qui pourrait faire perdre du travail est décoché et dit pourquoi.
Rien n'est supprimé avant un récapitulatif, et les branches distantes ne sont jamais touchées. Le mod fait partie de la
base du setup.

![La fenêtre Nettoyer les branches sur un dépôt, avec ses trois sections](images/branch-cleanup-list.png)

## Où le trouver

Clic droit sur un espace dans le rail ou la liste des espaces : **Nettoyer les branches…** se trouve dans le
[menu de l'espace](islands.fr.md#menus-du-clic-droit), après les entrées worktree, quand le dossier de l'espace est dans un
dépôt git. La fenêtre travaille sur le dépôt de cet espace, sur sa machine (cet ordinateur ou une machine distante).

## Prérequis

- git sur la machine de l'espace.
- Pour les pull requests fusionnées en squash : le mod optionnel [Pull requests](pull-requests.fr.md) (`gh` pour
  GitHub, `az` pour Azure DevOps). Sans lui, ces branches restent décochées (voir [plus bas](#sûr-ou-non)).

## La liste

À l'ouverture, la fenêtre synchronise avec `origin` (`git fetch --prune`, 20 secondes au plus), puis lit le dépôt.
La ligne sous le titre indique combien d'éléments sont à supprimer et combien sont mis de côté parce que quelque chose
pourrait être perdu. L'heure de la dernière synchronisation est à droite, avec **Synchroniser** pour synchroniser et
relire.

Trois sections, chacune avec son compteur et **Cocher ce qui est sûr** (ou **Tout décocher** quand tout est coché) :

- **Worktrees** : les autres copies de travail du dépôt, avec leur dossier. Un worktree dont le dossier a déjà disparu
  s'affiche « dossier déjà supprimé, git le liste encore », avec **À oublier**.
- **Fusionnées dans main** (le nom de la branche par défaut) : les branches locales dont le dernier commit est dans la
  branche par défaut. **Distante conservée** signale que la branche existe encore sur le dépôt distant : seule la
  branche locale part.
- **Branche distante supprimée** : les branches locales qui suivaient une branche distante qui n'existe plus.

Chaque ligne affiche à droite l'âge du dernier commit. Un clic sur une ligne la coche ou la décoche. **Entrée** passe
à la suite, comme **Supprimer N…** : la liste elle-même ne supprime jamais rien.

La branche par défaut est `origin/HEAD`, sinon la première de `origin/main`, `origin/master`, `main` et `master`. Sans
elle, impossible de repérer les branches fusionnées, et la section le dit.

### Sûr ou non

Cochés d'office (rien n'est perdu) :

- une branche fusionnée : ses commits sont dans la branche par défaut ;
- une branche dont la branche distante a été supprimée, quand aucun de ses commits ne manque au dépôt distant et à la
  branche par défaut, ou quand sa pull request a été fusionnée avec le même dernier commit (**Pull request fusionnée** :
  le cas courant d'une fusion en squash) ;
- un worktree propre, sans espace ouvert dessus (retirer un worktree garde sa branche) ;
- un worktree dont le dossier a déjà disparu.

Décochés, teintés en ambre, avec une étiquette qui dit pourquoi :

- **N modifications non commitées** : le worktree contient des modifications qui seraient perdues ;
- **Ouvert dans un espace** : un espace affiche ce worktree (son nom en infobulle) ; le supprimer ferme l'espace ;
- **N commits uniquement ici** : des commits présents sur aucune branche distante ni dans la branche par défaut (une
  branche supprimée sur le dépôt distant sans que sa pull request soit vue comme fusionnée, ou un worktree détaché avec
  ses propres commits).

Un worktree **verrouillé** s'affiche grisé et ne peut pas être coché (la raison du verrou est en infobulle).

Jamais listées : la branche extraite dans l'espace, la branche par défaut et toutes les branches extraites dans un
worktree (git refuse de les supprimer ; retirer d'abord le worktree, puis **Relire**). Les branches distantes ne sont
jamais supprimées.

## Le récapitulatif

![Le récapitulatif avant la suppression, avec un worktree coché malgré ses modifications](images/branch-cleanup-confirm.png)

**Supprimer N…** relit d'abord tout. Un élément qui a changé depuis la lecture (un nouveau commit, de nouvelles
modifications, un espace ouvert dessus) est retiré du lot et nommé dans une carte ambre : revenir à la liste pour le
revérifier.

Le récapitulatif regroupe ce qui va se passer : worktrees retirés avec leur dossier, worktrees oubliés, branches locales
supprimées. Chaque élément coché malgré un avertissement a une carte rouge qui dit ce qui est perdu (modifications non
commitées, commits qui n'existent que là, espace qui se ferme). **Supprimer N** (ou **Entrée**) lance la suppression ;
**Retour** (ou **Échap**) revient à la liste avec les choix conservés.

Dans l'ordre : les espaces ouverts sur les worktrees cochés se ferment (leurs terminaux s'arrêtent d'abord), les worktrees
sont retirés (de force seulement quand leurs modifications ont été acceptées), git oublie les dossiers disparus
(`git worktree prune`, qui oublie tous les worktrees disparus, cochés ou non : seules les traces de git partent), puis
les branches sont supprimées.

## Le résultat

![Le résultat, avec un élément qui n'a pas pu être supprimé](images/branch-cleanup-result.png)

La fenêtre indique ensuite combien d'éléments ont été supprimés. Chaque échec a sa propre carte rouge avec la raison (le
message de git en infobulle), et ce qui a été supprimé est listé en dessous. **Relire** relit le dépôt : une branche qui
était extraite dans un worktree retiré apparaît alors.

## Problèmes connus

- Seul le dépôt distant `origin` est synchronisé et lu.
- Pull requests : seules les 200 dernières fusionnées sont demandées. Une branche plus ancienne fusionnée en squash
  reste décochée avec « commits uniquement ici ».
- Un worktree qui contient des sous-modules n'est pas retiré (git refuse sans forcer, et forcer pourrait perdre des
  commits de sous-modules jamais poussés) : le retirer depuis le menu de son propre espace (**Retirer le worktree**), qui
  les vérifie.

## Dépannage

- **« Dépôt distant injoignable »** : la synchronisation a échoué ou a pris plus de 20 secondes (hors ligne, demande
  d'identifiants, VPN). La liste vient de la dernière synchronisation ; **Synchroniser** réessaie.
- **« Pull requests non vérifiées »** : le mod Pull requests n'est pas installé, ou `gh` / `az` a échoué (pas connecté,
  GitHub limite les requêtes). Les branches fusionnées en squash restent décochées ; les cocher à la main si leur pull
  request a été fusionnée.
- **« Les terminaux de l'espace ne sont pas encore arrêtés »** : un programme de l'espace ne s'est pas arrêté en 10 secondes.
  **Relire** dans un moment.
- **« Le worktree est verrouillé »** : le déverrouiller (`git worktree unlock <chemin>`) dans son espace, puis relancer
  le nettoyage.
