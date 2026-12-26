# Projet GitHub

[English](gh-project.md)

Le panneau Projet GitHub affiche le projet GitHub (les tableaux de GitHub Projects) lié au dépôt
courant : le sprint ou la phase en cours, l'avancement global par statut, et les éléments bloqués, en cours ou
prêts, avec une carte de survol par élément. Il n'apparaît que pour les dépôts qui ont un projet ouvert, et se replie
dans le cas contraire.

![Le panneau Projet GitHub](images/gh-project-panel.png)

## Où le trouver

- **Le panneau Projet** : dans la colonne de droite de la disposition islands, sous Pull requests. Il peut être
  déplacé par son en-tête vers l'autre colonne latérale.
- Il suit le terminal courant : le dossier du pane actif de l'onglet actif (ou le dossier de l'espace), sur la machine de
  l'espace.
- Il s'affiche quand le dépôt est sur GitHub et a au moins un projet ouvert, ou quand l'accès à GitHub doit être
  réparé (pour le signaler). Sinon il se replie. Pour un dépôt déjà vu, il s'affiche ou se masque aussitôt.
- **La carte d'élément** : survoler un élément. La carte s'ouvre à côté du panneau.

## Prérequis

- **git** sur la machine de l'espace, et **Python 3** sur cet ordinateur (`python3` ; `python` sous Windows).
- Le remote `origin` du dépôt sur github.com.
- La CLI GitHub connectée **avec la portée `read:project`** :

  ```sh
  gh auth login -h github.com -s read:project      # première connexion
  gh auth refresh -h github.com -s read:project    # déjà connecté : ajouter la portée
  ```

  **Connecter GitHub** dans la fenêtre Volchan's Herd lance la connexion avec cette portée.
- Un projet lié au dépôt sur GitHub (dans le dépôt, onglet **Projects**, **Link a project**).

## Fonctionnalités

### En-tête

- **Projet** et le titre du projet.
- Le moment de la dernière lecture : « à l'instant », « 3 min », « 2 h » ; infobulle « Mis à jour à 14:32 ». En ambre
  quand la dernière actualisation a échoué, avec « Données de 14:32 · échec à 14:40 : … » dans l'infobulle.
- Une flèche pour ouvrir le projet sur GitHub (**Ouvrir le projet sur GitHub**) et **Actualiser** (une icône d'activité
  pendant la lecture).
- Le panneau lit le projet toutes les 2 minutes tant que la fenêtre est visible, et sur **Actualiser**.

### Choisir le projet et le périmètre

- Quand le dépôt a plusieurs projets ouverts, un sélecteur liste leurs titres. Le choix est conservé par dépôt.
- Quand le projet contient des éléments de plusieurs dépôts : **Ce dépôt** / **Tout le projet**, chacun avec son nombre
  d'éléments. Le choix est conservé par dépôt.

![Sélecteurs de projet et de périmètre avec une phase de jalon](images/gh-project-scope.png)

### Phase

Affichée quand le projet a un champ d'itération avec une itération en cours, ou un champ à choix unique nommé Phase,
Milestone ou Sprint (ou encore Jalon ou Étape) :

- Itération : son titre (« Sprint 14 »), ses dates (début → fin) et les jours restants (« 2 j restants » ; en rouge à
  2 jours ou moins, en ambre avant).
- Champ à choix unique : le nom de la phase (« Milestone Beta »), sa position (« 2 sur 4 ») et les éléments terminés
  dans cette phase.
- Une barre de progression.

### Avancement

- **Avancement** et le nombre d'éléments terminés sur le total.
- Une barre découpée par statut, chaque partie à la couleur GitHub du statut, et une légende : couleur, nom du statut,
  nombre d'éléments.

### Éléments

- Trois groupes avec un compteur : **BLOQUÉS** (rouge), **EN COURS** (ambre), **PRÊTS** (bleu). Les éléments terminés
  et le backlog ne sont pas listés.
- Répartition des statuts dans les groupes : un statut rouge ou nommé par exemple « Blocked » est bloqué ; « Done »,
  « Closed », « Completed », « Shipped », « Merged » (ou le dernier statut) est terminé ; du premier statut jaune ou
  orange, ou nommé par exemple « In progress », « Doing », « Review », jusqu'au statut terminé, c'est en cours ; avant
  cela, un statut bleu ou nommé par exemple « Ready » ou « Todo » est prêt ; le reste est du backlog. Les issues fermées et
  les pull requests fusionnées comptent comme terminées.
- Une ligne par élément : un point à la couleur de son statut, le numéro (vide pour les brouillons), le titre (les
  brouillons sont estompés et en italique), et la première personne assignée (ou la valeur d'un champ nommé « Agent »). Un clic
  l'ouvre sur GitHub.
- Quand tout est terminé : **Tout est fait**.
- Sous la liste, un lien vers le reste sur GitHub : « 6 en Backlog, sur GitHub » (les éléments sans statut sont
  comptés aussi).

### Carte d'élément

- Une icône de type (pull request, issue ou brouillon), le numéro ou « brouillon », le dépôt quand c'en est un autre, et
  « mis à jour il y a 3 h ».
- Le titre, puis chaque champ du projet dans l'ordre du projet (les valeurs à choix unique sous forme de pastilles
  colorées), ou seulement son statut (« sans statut »).

![Une carte d'élément à côté du panneau, avec les champs du projet](images/gh-project-card.png)

## Réglages

Pas de fenêtre de réglages. Les choix faits dans le panneau sont enregistrés dans
`~/.config/herdr-app/mods/gh-project/config.json` :

| Réglage | Où | Par défaut |
|---------|----|------------|
| Projet affiché | sélecteur de projet, par dépôt | le premier projet ouvert |
| Ce dépôt / Tout le projet | sélecteur de périmètre, par dépôt | Ce dépôt |

## Dépannage

- **Accès aux projets GitHub requis** (ambre) : `gh` est connecté sans la portée `read:project`. La carte affiche la
  commande `gh auth refresh -h github.com -s read:project` et **Copier la commande**. La lancer dans un terminal,
  accepter dans le navigateur, puis cliquer sur **Actualiser**.

  ![La carte « Accès aux projets GitHub requis », et la carte « GitHub déconnecté »](images/gh-project-scope-missing.png)
- **GitHub déconnecté** (ambre) : « gh n'est plus connecté à GitHub sur cette machine : le reconnecter, puis
  actualiser. » **Se reconnecter** ouvre un terminal en bas de la fenêtre avec la commande de connexion.
- **GitHub limite les requêtes** (ambre) : « Nouvel essai automatique toutes les 2 minutes, ou avec le bouton
  actualiser. » Quand des données étaient déjà affichées, elles restent et seule l'heure de l'en-tête passe en ambre.
- **Lecture du projet impossible** : GitHub a renvoyé une erreur ; le message suit (le survoler pour lire le texte complet).
- **Le panneau n'apparaît pas** : le dépôt n'est pas sur github.com, n'a aucun projet ouvert lié, ou le terminal actif
  est dans un autre dossier. Lier le projet au dépôt sur GitHub, puis changer de terminal ou actualiser Pull requests.
  Le panneau Pull requests réaffiche ce panneau au retour sur un dépôt connu pour avoir un projet.
- **Pas de carte de phase** : le projet n'a ni champ d'itération avec une itération en cours, ni champ à choix unique
  nommé Phase, Milestone ou Sprint.
- **Un élément est dans le mauvais groupe** : les groupes viennent des noms et des couleurs des statuts (voir
  [Éléments](#éléments)). Renommer ou recolorer le statut dans les paramètres du projet sur GitHub.

<!-- IMAGES:
gh-project-panel.png: the Project panel in the right column for a fictive project "Storefront roadmap": phase card "Sprint 14 · 12/08/2026 → 12/21/2026 · 2 d left" in red, project and scope switches, progress "18 / 32 done" with a 5-colour bar and its legend, BLOCKED 1, IN PROGRESS 3, READY 4 rows with assignee chips (fictive logins), footer "6 in Backlog, on GitHub". Pull requests panel visible above.
gh-project-card.png: item card (top left, next to the panel) on issue #212 "Retry failed payments": issue icon, "updated 3 h ago", fields Status (yellow chip In progress), Priority (red chip P1), Size 3, Sprint "Sprint 14".
gh-project-scope.png: crop of the top of the panel with the project switch (two projects) and the "Mobile app" project selected and the scope switch "This repository 9 / Whole project 14", plus a select-field phase "Milestone Beta · 2 of 4 · 5 / 9".
gh-project-scope-missing.png: the amber "Access to GitHub projects required" card with the command box and Copy the command; next to it the "GitHub signed out" card with Sign in again.
-->
