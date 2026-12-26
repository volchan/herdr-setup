# Fenêtre Volchan's Herd

[English](volchan-herd.md)

La fenêtre Volchan's Herd est l'accueil du setup. Une barre latérale la partage en sept sections : **Aperçu** (ce qui
reste à faire, puis l'état du setup), **Mods** (les mods optionnels et leur installation), **Agents**, **Règles par
dossier** (le navigateur qui ouvre les liens et le compte Claude Code sur lequel un agent démarre, selon le dossier),
**Apparence** (fond d'écran et opacité des îlots), **Mises à jour** (nouvelles versions du setup) et **Général**
(langue, machines, dossier du setup, sauvegarde et désinstallation). Les réglages de Revive s'ouvrent depuis sa ligne
dans Mods.

## Accueil

Au premier lancement de Herdr après une première installation, la fenêtre s'ouvre une fois d'elle-même, sur un seul
écran de 720 de large : la seule fenêtre spontanée du setup. Son en-tête dit **Base installée, déjà active**. **Déjà
fait** liste la disposition islands, le thème et la police, les agents trouvés et appliqués par l'installeur (Claude
Code comme principal quand il est là ; **Modifier** ouvre [Agents](#agents) dans la fenêtre complète) et la
sauvegarde de la config d'avant. **Mods proposés pour ce Mac** (ce PC, cette machine) montre chaque mod optionnel sur
deux colonnes, chacun avec sa ligne de prérequis, ou ce qu'il apporte quand il n'a besoin de rien ; les recommandés
sont cochés (Arborescence de fichiers, Graphe git, Stats machine, Barre de session Claude Code, Pull requests, Titres
automatiques, Revive, et Calendrier du jour sur un Mac ou sur un PC avec Outlook classique), ceux dont les prérequis
manquent ne peuvent pas l'être. Au-dessus, un bouton **Même sélection que sur build-box** par machine distante
connue de Herdr dont le setup liste ses mods (`mods` dans setup.json, lu par SSH) coche plutôt les mods de cette
machine, ceux que ce système fait tourner et dont il a les prérequis ; une coche s'affiche sur le bouton tant que la
sélection est la même. **Installer N mods** lance l'installation et ouvre la fenêtre complète sur
[Mods](#mods), qui la suit ; **Plus tard** et **Échap** ferment simplement. Il est noté comme vu dès qu'il s'affiche
(`welcomed` dans setup.json) : il ne revient jamais, et une installation existante mise à jour vers cette version ne
le voit pas.

![L'accueil après une première installation](images/volchan-herd-welcome.png)

![L'accueil sur une deuxième machine, avec la sélection de build-box](images/volchan-herd-welcome-like.png)

## Où la trouver

- **Bouton du rail** : l'icône de paquet en bas du rail, intitulée **Volchan's Herd**, sous Conteneurs et Revive (voir
  [le pied du rail](islands.fr.md#pied-du-rail)). L'icône prend la couleur d'accent avec une petite marque tant que quelque
  chose reste : agents pas encore choisis, un réglage à faire (GitHub non connecté, agendas, Revive incomplet…), ou
  nouveaux mods optionnels (ajoutés par une version et pas encore affichés dans [Mods](#mods) ; un mod non coché ne
  compte jamais). Quand une nouvelle version du setup est sortie, la marque devient une pastille numérotée et le bouton
  ouvre la fenêtre sur [Mises à jour](#mises-à-jour). Les agents et les mods sont lus dans les fichiers du setup : la
  marque s'affiche même si la fenêtre n'a jamais été ouverte.
- **Notification** : quand une nouvelle version du setup est publiée, **Mise à jour de Volchan's Herd** / « Version
  {latest} disponible (installée : {current}) » s'affiche 15 secondes ; **Ouvrir** ouvre
  [Mises à jour](#mises-à-jour).

  ![Le bouton du rail avec sa pastille numérotée, et la notification de mise à jour](images/volchan-herd-update-badge.png)
- **Palette de commandes** : **Wallpaper** ouvre la fenêtre directement sur sa [section Apparence](wallpaper.fr.md),
  **Revive settings** sur sa [section Revive](#revive) (titres d'entrée en anglais).
- **Depuis Revive** : **M** ou le bouton Réglages de la fenêtre [Revive](revive.fr.md) l'ouvre sur sa section Revive.
- **Depuis un espace** : **Navigateur…** et **Compte Claude…** dans le [menu d'un espace](islands.fr.md#menus-du-clic-droit)
  l'ouvrent sur [Règles par dossier](#règles-par-dossier).
- **D'elle-même**, seulement au lancement : une fois sur son [accueil](#accueil) au premier lancement après une
  première installation, et quand une installation démarrée depuis cette fenêtre tourne encore après un
  rechargement (elle s'ouvre sur Mods, pour suivre l'installation jusqu'au bout). Sinon, elle ne s'ouvre pas
  d'elle-même, ni après une installation, ni au lancement, ni quand un espace s'ouvre sur une machine distante : la
  marque du bouton du rail signale ce qui reste. Une installation qui n'a rien écrit depuis 15 minutes compte comme interrompue et ne la rouvre
  pas.

Elle s'ouvre comme une fenêtre de 960 × 720 (plus petite quand la fenêtre de l'application l'est)
au-dessus de l'application assombrie, sur **Aperçu** sauf si elle est ouverte pour une section donnée. La fermer avec
**Échap**, le bouton **x** ou un clic sur la zone assombrie autour. Ouverte depuis Revive, elle prend la même taille.

## Prérequis

- Le setup installé avec son installeur (la fenêtre lit le clone du dépôt du setup et lance `setup/configure.py` avec
  Python 3 : `python3`, ou `python` sur Windows).
- macOS, Linux ou Windows. Les textes disent « ce Mac » sur macOS, « ce PC » sur Windows et « cette machine » sur Linux.
- La ligne GitHub a besoin de `gh` ; la ligne des capteurs a besoin du mod Stats machine. La désinstallation remet en
  place la sauvegarde faite à la première installation quand elle existe.

## Fonctionnalités

### Barre latérale

- En haut, le nom **Volchan's Herd** et la version du setup installée.
- Une entrée par section, avec son état à droite :
  - un nombre dans une pastille d'accent : **Aperçu** compte les choses à faire, **Mods** les nouveaux mods
    optionnels, **Mises à jour** une nouvelle version ;
  - un point d'accent : quelque chose à faire dans cette section (agents à choisir, une règle dont le navigateur
    manque ou dont le compte n'est pas connecté) ;
  - une marque d'état : verte quand c'est réglé (agents choisis), ambre quand aucun agent n'a été trouvé ou qu'une mise
    à jour attend une fusion, rouge quand une installation a échoué ou que le dossier du setup manque (sur **Général**),
    la marque « en cours » pendant l'installation de mods ou une mise à jour.
- Les sept entrées sont toujours là ; les réglages de Revive s'ouvrent depuis sa ligne dans [Mods](#mods) et gardent
  **Mods** en surbrillance.
- Pendant une installation de mods, un petit encart en bas la suit depuis n'importe quella section : **Installation…** et
  le mod en cours de téléchargement (ou **Copie des mods et mise en place…**), puis **N mods installés** ou
  **Installation échouée**. Le décompte des téléchargements est dans le pied de fenêtre de Mods. Un clic sur l'encart mène à **Mods**.
- Quand la fenêtre fait moins de 760 px de large, la barre ne garde que les icônes (les noms en infobulle, les états
  en petits points).
- La langue se choisit dans [Général](#général).

### En-tête

Chaque section a son nom, une ligne d'état dessous colorée selon l'état (pour Aperçu : **Lecture du setup…**, **Base
installée. N choses à faire**, **Base installée. Aucun agent trouvé** en ambre, **Base installée. Choisir les mods
optionnels**, **Setup terminé, déjà actif** en vert, ou l'état de l'installation), et **x** pour fermer.

### Aperçu

![Aperçu avec une chose à faire](images/volchan-herd-overview.png)

- **À FAIRE** : une carte par chose qui reste, chacune avec un bouton qui y mène :
  - **Choisir les agents de ce Mac** (ou **de ce PC**, **de cette machine**), « N trouvés. Le setup règle ceux qui sont cochés » :
    **Choisir** ouvre [Agents](#agents) ;
  - les connexions qui restent : **Connecter GitHub**, **Choisir les agendas**, **Installer les capteurs**
    (facultatif) : voir [Connexions](#connexions) plus bas ;
  - **Revive** tant que son installation est incomplète (« À compléter : hooks Codex manquants ») : **Compléter**
    ouvre les réglages de Revive ;
  - **N nouveaux mods**, « Ajoutés par la dernière version. Rien ne s'installe sans être coché » : **Voir les mods**
    ouvre [Mods](#mods), qui les marque comme vus.
- Quand il ne reste rien : une carte verte **Tout est en place**, « Rien ne reste à faire. Les réglages se changent à
  tout moment, dans les sections à gauche ».
- **ÉTAT DU SETUP** : quatre lignes ; un clic sur une ligne à chevron ouvre sa section :
  - **Version** : la version installée, puis « {version} disponible » en couleur d'accent ou **À jour** en vert ;
    ouvre [Mises à jour](#mises-à-jour) ;
  - **Agents** : les agents choisis (« Claude Code (principal), Codex »), **À choisir**, ou **Aucun agent trouvé** en
    ambre ;
  - **Connexions** : GitHub et les agendas (« GitHub connecté · 2 agendas actifs »), ou **Rien à connecter** ;
  - **Revive** : son état (« Prêt · 3 agents · zsh · message après redémarrage activé »), en ambre tant qu'il est
    incomplet ; ouvre les réglages de Revive, ou [Mods](#mods) quand Revive n'est pas installé.

<a id="connexions"></a>
#### Connexions

Les connexions dont les mods installés ont besoin s'affichent en cartes À FAIRE tant qu'elles restent, puis dans la
ligne **Connexions** de l'état du setup une fois faites. Une carte ajoutée par un mod qui vient d'être installé porte une
pastille **nouveau** ; les cartes facultatives portent **Facultatif**.

| Carte | Affichée quand | Bouton | État terminé |
|-------|----------------|--------|--------------|
| **Connecter GitHub** | `gh` est installé et Pull requests ou Projet GitHub est installé, mais `gh` n'est pas connecté | **Connecter** : ferme la fenêtre et ouvre en bas un terminal qui lance `gh auth login` | **GitHub connecté** |
| **Choisir les agendas** | Calendrier du jour est installé | **Choisir** : ouvre la fenêtre de réglage des agendas | **N agendas actifs** |
| **Installer les capteurs** (facultatif) | Stats machine est installé et les outils de température et de ventilateurs manquent (`macmon` et iSMC sur macOS, `sensors` sur Linux, LibreHardwareMonitor sur Windows) | **Installer** : demande le mot de passe administrateur | S'ils ont été refusés dans Stats machine : pas de carte |

### Mods

![La section Mods : les mods installés en lignes, puis ceux disponibles](images/volchan-herd-optional-mods.png)

![La carte Installés : les mods GitHub à connecter en tête, un retrait demandé dans sa ligne](images/volchan-herd-mod-settings.png)

- **Lecture des mods installés…** jusqu'à la réponse de la vérification. Sous le titre, l'état : « 12 installés,
  2 réglage(s) à faire » tant que quelque chose est à faire.
- **INSTALLÉS** : une ligne par mod installé, ceux qui ont quelque chose à faire en tête. Chaque ligne a son icône, son
  nom (le survol montre son identifiant et sa provenance) et une ligne d'état venue du mod (« Cette machine :
  11 métriques actives sur 12 · lecture toutes les 2 s », « GitHub connecté », ou sa description). Une ligne à faire
  est en couleur d'accent et vient avec son action : **Connecter** (GitHub non connecté), **Autoriser l'accès** (accès
  à Calendrier refusé) ou **Réglages**.
  - **Réglages**, pour les mods qui ont leur propre fenêtre (**Stats machine**, **Calendrier du jour**, **Saisie des
    temps Atiméüs**) : ouvre cette fenêtre directement, même quand la mise en page masque le bloc du mod ; son en-tête a
    un lien **Volchan's Herd** qui revient ici. Celui de **Revive** ouvre les [réglages de Revive](#revive).
  - **Retirer**, sur chaque mod installé : confirmé dans la ligne (« Retirer Graphe git ? », « Ses réglages et données
    sont gardés : le réinstaller les retrouve ») avec **Annuler** et **Retirer**. Le retrait enlève le dossier du mod,
    ses fichiers et son bloc de mise en page après une sauvegarde datée ; ses données et réglages restent, une
    réinstallation les retrouve. Pendant le retrait, la ligne l'indique et le pied affiche « Retrait de Graphe git… »,
    puis « Graphe git retiré ». En cas d'échec, une carte dit « Le mod est toujours installé ». **Retirer** est grisé
    sur la machine éditrice (les mods du setup vivent dans ce dossier).
- **DISPONIBLES** : une ligne par mod optionnel non installé, uniquement pour les mods qui fonctionnent sur ce système.
  Chaque ligne a :
  - une case **Installer** (décochée au départ : rien ne s'installe sans être coché), son nom, une pastille **nouveau**
    pour un mod ajouté par une version et jamais affiché, et ce qu'il apporte. Le survol du nom montre son identifiant
    et sa provenance : « {id} · téléchargé depuis {repo}, avec les modifications du setup » pour les mods externes,
    « {id} · mod du setup » sinon ;
  - sa ligne de prérequis, calculée sur cette machine (jamais tirée du texte du catalogue) et qui la nomme : ce qui
    a été trouvé (« gh trouvé, connecté à GitHub », « devpod trouvé », **Rien à installer**), ce qui se règle
    après l'installation (« gh trouvé, pas connecté : à connecter après l'installation » ; Calendrier du
    jour : « Calendrier de macOS · macOS demandera l'accès », « Outlook classique, trouvé sur ce PC » ou
    « À régler ensuite : une adresse iCal… »), ou ce qui manque, atténué (« devpod absent de ce Mac »,
    « Ni gh ni az sur cette machine »). Un outil manquant ajoute la commande d'installation de ce système avec
    **Copier** (`brew install gh`, `winget install GitHub.cli`), ou **Comment installer {outil}** sous Linux, et
    **Actualiser**. Jamais en rouge.
- Sous la liste : « Chaque mod se retire ensuite, ses réglages sont gardés ». Les mods non cochés restent dans la liste
  et ne comptent nulle part : un mod peut être installé à tout moment. Afficher la liste marque les nouveaux comme vus
  (`configure.py --later`) : le rail et la barre latérale cessent de les compter ; leur pastille **nouveau** reste
  jusqu'à la fermeture de la fenêtre.
- Quand un prérequis manque, la case est grisée (infobulle : la ligne de prérequis). Pendant une installation ou un
  retrait, toutes les cases sont verrouillées (infobulle **Une installation est en cours**).
- **Tous les mods optionnels sont installés** quand il n'en reste aucun.
- Pied de fenêtre, tant qu'au moins un mod est coché : « N cochés » et **Installer N mods**.

#### Progression de l'installation

Un clic sur **Installer N mods** place une liste **INSTALLATION EN COURS** en haut de la section, une ligne par mod, dans
l'ordre de traitement : d'abord les mods fournis avec le setup, puis chaque téléchargement, puis la copie. Rien ne
redémarre ; chaque mod est actif dès qu'il est installé, et les autres sections restent ouvertes pendant ce temps
(l'encart de la barre latérale suit l'installation). Les cases reviennent à la fin de l'installation.

![Installation de trois mods](images/volchan-herd-install.png)

- États d'une ligne : **En file**, **En attente du téléchargement**, **Téléchargement depuis {repo}…**,
  **Téléchargé, en attente de l'installation**, **Fourni avec le setup, prêt**, **Installation de {mod}…**, puis
  **Téléchargé depuis {repo}, modifications du setup appliquées. Déjà actif** ou **Mod du setup, installé. Déjà
  actif**.
- Le pied de fenêtre dit ce qui se passe : **Préparation…**, **Préparation des mods de base…**,
  **Téléchargement 2 sur 3 : {nom}…**, **Copie des mods et mise en place…**.
- Quand tout est fini, le pied de fenêtre indique **Tous les mods choisis sont installés et déjà actifs**.
  La liste se vide à l'ouverture d'une autre section ; les réglages des nouveaux mods apparaissent dans l'Aperçu (et
  dans leur propre section).
- Après une installation qui a ajouté le [Calendrier du jour](calendar-day.fr.md), une fenêtre peut suivre, une
  fois : quand il n'a rien à montrer (aucune source sous Linux ou sur un PC sans Outlook classique, ou accès macOS
  refusé), Volchan's Herd se ferme et les réglages du calendrier s'ouvrent (voir son premier lancement). Sur un Mac,
  le pied de fenêtre indique **macOS demande l'accès à Calendrier** tant que la question de macOS est affichée. Les
  réglages des autres mods restent des lignes de l'Aperçu.
- Un mod en échec affiche **Échec, rien n'a été appliqué** avec un bouton **Réessayer**, et une carte qui explique :
  - un téléchargement en échec : « {mod} n'a pas été téléchargé. {repo} n'a pas répondu. Rien n'a été appliqué
    pour ce mod, les N autres sont installés. » ;
  - autre erreur : « {mod} n'a pas été installé », l'erreur, et « Rien n'a été appliqué pour ce mod. »
- Une installation sans progression pendant 15 minutes (machine en veille, processus arrêté) s'affiche ainsi :
  **Installation interrompue (machine en veille ou processus arrêté). Rien n'est perdu : relancer l'installation.**

Les agents cochés mais pas encore appliqués sont enregistrés en même temps que les mods.

<a id="revive"></a>
### Réglages de Revive

Les réglages de [Revive](revive.fr.md), ouverts depuis **Réglages** sur sa ligne dans [Mods](#mods), l'entrée **Revive
settings** de la palette, ou **M** dans la fenêtre Revive. Ils ne sont pas dans la barre latérale ; **Mods** reste en
surbrillance. **Échap** ferme la fenêtre (dans un champ de texte, **Échap** quitte
d'abord le champ). L'en-tête indique **Prêt, déjà actif** ou **Installation à compléter**, avec la version de Revive. Sans Revive installé
(ouvert depuis la palette), la section contient une seule ligne discrète, **Revive n'est pas installé**, avec **Voir les
mods**, qui ouvre [Mods](#mods).

![La section Revive](images/volchan-herd-revive.png)

- **AGENTS ET SHELL** : chaque agent trouvé par Revive, avec **Hooks en place**, **Extension en place** ou **Plugin en
  place** (en ambre s'il manque), les shells avec **Bloc de démarrage en place**, et « Une session est retenue dès son
  premier message ». Tant que quelque chose manque, la carte est mise en avant et **Installer** le met en place
  (« Met en place ce qui manque, sans redémarrer Herdr ») ; le résultat s'affiche dessous.
- **APRÈS UN REDÉMARRAGE** : **Envoyer un message après un redémarrage** (un interrupteur) et son texte : le premier
  message des sessions reprises après un redémarrage de la machine (Claude Code, Codex, Cursor, Antigravity CLI).
- **AVANT UN REDÉMARRAGE** : le texte saisi dans chaque agent en cours par **Prévenir les agents**, envoyé depuis la
  fenêtre Revive.
- Les textes sont enregistrés pendant la saisie ; **Rétablir** apparaît dès qu'un texte diffère de
  celui de Revive. Un texte qui ne peut pas être enregistré affiche **Message non enregistré** et est réessayé à la
  frappe suivante.
- Fermer la fenêtre (**Échap**, **x** ou un clic sur la zone assombrie) enregistre d'abord un texte en
  cours de saisie ; si cet enregistrement échoue, la fenêtre reste ouverte sur cette section avec **Message non
  enregistré**. Passer à une autre section n'arrête pas un enregistrement en cours.

### Agents

![La section Agents après une première installation](images/volchan-herd-agents.png)

Les agents de code trouvés sur cette machine (Claude Code, Codex, Pi, oh-my-pi, Cursor, Gemini, Copilot, OpenCode), et
ceux avec lesquels le setup travaille.

- **Recherche des agents…** avec deux lignes provisoires pendant la recherche.
- **Un agent trouvé** : « {agent} trouvé. Le setup le règle ».
- **Plusieurs trouvés** : **Agents de ce Mac** (ou **de ce PC**, **de cette machine**), « N trouvés. Le setup règle ceux qui sont
  cochés ». Chaque ligne a une case à cocher, l'icône et le nom de l'agent, et ce que le setup apporte pour lui, par
  exemple Claude Code : « Barre de session, pages ouvertes ici, Revive » ; Codex : « Revive. Pages : lien à cliquer ».
  - Avec deux agents cochés ou plus, une ligne sous la liste : **Pour les tâches à un seul agent :** et une liste des
    agents cochés. L'agent principal est celui des actions qui n'en prennent qu'un, comme la résolution d'un conflit
    dans [Mises à jour](#mises-à-jour).
  - **Appliquer** n'apparaît que quand le choix diffère de celui appliqué. Le bouton est désactivé, avec l'infobulle
    **Cocher au moins un agent**, quand rien n'est coché. Après **Modifier** sans rien changer, **Annuler** revient en
    arrière.
- **La ligne de Claude Code** : sous la ligne de Claude Code, une ligne sur ses comptes ici et un bouton ; comptes,
  règles et réglages du setup par compte sont dans [Règles par dossier](#règles-par-dossier).
  - « 2 comptes Claude Code · Acme par défaut, 2 règles par dossier » (ou « 1 compte : Acme »), **Gérer** ouvre
    Règles par dossier.
  - Plusieurs comptes et aucune règle : « Tous les agents démarrent sur Acme », **Donner un compte à un dossier**
    ouvre Règles par dossier sur un nouveau dossier.
  - Un autre outil choisit le compte selon le dossier : « direnv choisit déjà le compte dans 2 dossiers », **Gérer**.
  - Une règle sur un compte non connecté : en ambre, « 1 règle mène à un compte non connecté », **Se connecter**.
- **Voir les autres agents** / **Masquer les agents pas installés** affiche ou masque les agents que le setup connaît
  mais qui ne sont pas installés ici (estompés, **Pas installé**), et combien d'autres agents Herdr connaît sans réglage du setup.
- **Aucun agent** : une carte ambre **Aucun agent de code sur ce Mac** : Herdr fonctionne sans, mais Revive et la
  résolution des conflits de mods ont besoin d'un agent. **Actualiser** relance la recherche après
  l'installation d'un agent.
- **Après application** : une coche, « {agent} réglé » ou « N agents réglés », la liste (l'agent principal marqué
  « (principal) ») et **Appliqué, déjà actif**. **Modifier** rouvre le choix. Dessous, une ligne par agent que le
  setup ne peut pas gérer complètement, par exemple « Codex : pas de barre de session ; les pages ne s'ouvrent pas
  seules, le lien reste cliquable ». La ligne de Claude Code suit quand Claude Code en fait partie.
- Si l'application échoue : **Agents non appliqués :** suivi de l'erreur.

Les agents déjà choisis et toujours installés sont cochés ; s'il n'y en a aucun, tous les agents installés le sont.

<a id="navigateurs"></a>
<a id="comptes-claude"></a>
### Règles par dossier

![Règles par dossier : les réglages par défaut, les dossiers avec une règle et un navigateur absent](images/volchan-herd-rules.png)

Un seul tableau pour tout ce qui se choisit selon le dossier : le navigateur qui ouvre les liens de Herdr et le compte
Claude Code sur lequel un agent démarre (voir [Compte par dossier](../README.fr.md#compte-par-dossier)). Il remplace les
anciennes sections **Navigateurs** et **Comptes Claude** ; leurs règles sont lues dans les mêmes fichiers, rien n'est à
refaire. Chaque règle s'affiche sur la machine qui la garde (hors du dossier du setup), et une barre en haut passe de ce
Mac (ou ce PC) aux machines distantes de Herdr qui ont Claude Code (macOS et Linux ; une machine sans `sh` le signale) :

- **Les règles de navigateur** vivent sur la machine qui affiche Herdr (`~/.local/state/herdr/browsers.json`) : un lien
  venu du terminal d'un espace distant s'ouvre sur ce Mac, dans le navigateur choisi pour cette machine et ce dossier.
  Elles s'affichent toutes dans **Ce Mac**, dossiers distants compris. Les règles de navigateur propres à une machine
  distante ne valent que devant elle et ne s'affichent pas.
- **Les règles de compte Claude Code** vivent sur la machine où tourne Claude Code (son `claude-accounts.json`) : celles
  de ce Mac dans **Ce Mac**, celles d'une machine distante dans son onglet. Les modifier là écrit le fichier de cette
  machine.

- **Par défaut sur ce Mac** : le **Navigateur** (**Navigateur du système**, le choix du système, ou l'un des navigateurs
  trouvés sur cette machine avec chacun de ses profils : famille Chromium, Firefox ; les flèches circulaires les
  cherchent à nouveau après en avoir installé un) et le **Compte Claude Code** qui lance chaque agent qu'aucune règle ne
  couvre (affiché là où Claude Code est installé). Sur une machine distante, seul son compte s'affiche : les liens sont
  ouverts par le Mac ou le PC qui fait tourner Herdr.
- **Navigateur des liens ouverts sur ce Mac** (Ce Mac) : une ligne par dossier, avec son navigateur (et les liens qu'il
  couvre quand ce ne sont pas tous : **Liens Claude**, **Plannotator**, **Ports transférés**) et son compte, **par
  défaut** là où le dossier n'en a pas. La ligne d'un dossier distant nomme d'abord sa machine (`build-box › ~/code`) et
  n'a pas de compte : les comptes de cette machine sont dans son onglet. Le crayon modifie la ligne, la corbeille la
  retire. Les sous-dossiers sont compris ; le dossier le plus profond gagne, puis le réglage par défaut de la machine.
- **Dossiers avec une règle** (onglet d'une machine distante) : une ligne par dossier avec son **Compte Claude Code**,
  sans navigateur. Sous le tableau, une ligne discrète indique « Les liens venant de build-box s'ouvrent sur ce Mac.
  Leur navigateur se choisit dans Ce Mac », avec un lien vers cet onglet.
  - **Navigateur absent** : le navigateur d'une règle qui n'est plus installé est barré, et une carte rouge indique
    « {navigateur} n'est plus installé sur ce Mac », avec **Choisir un autre** ; en attendant, ses liens suivent la
    règle au-dessus, sinon le défaut. L'en-tête affiche « 1 règle vise un navigateur absent » et l'entrée de la barre
    latérale un point.
  - **Compte non connecté** : carte ambre « {compte} n'est pas connecté sur {machine} », « Les agents lancés dans
    {dossier} demanderont d'abord la connexion », avec **Se connecter**.
- **Tester un dossier** (le champ à l'éprouvette, sous le tableau, dès que l'onglet a une règle) : un dossier donne le navigateur et le compte
  qu'il obtient, et pourquoi ; la ligne qui l'emporte est mise en avant. Dans Ce Mac, un choix de machine à côté du
  champ (les machines qu'une règle de navigateur nomme) essaie un dossier distant : il donne le navigateur où
  s'ouvrent ses liens. Dans l'onglet d'une machine distante, il donne le compte. Au-delà de 4 machines, les onglets
  et les choix de machine deviennent une liste.
- **Le dossier d'un lien** : celui du programme qui l'ouvre (Claude Code, Plannotator), sinon celui de l'espace actif
  (ports transférés, mods). Un lien ouvert sur une machine distante porte le dossier de cette machine. Les liens cliqués
  dans un terminal restent hors de portée : Herdr les ouvre dans le navigateur du système. Les règles de compte
  s'appliquent au lancement d'un agent : ceux qui tournent gardent leur compte.

#### Ajouter un dossier

![Un nouveau dossier prérempli depuis le menu d'un espace](images/volchan-herd-rules-add.png)

**Ajouter un dossier** (pied de fenêtre) ou le crayon d'une ligne ouvre un seul formulaire au-dessus du tableau, avec les
champs de l'onglet où il s'ouvre :

- **Dossier** : saisi (`~` est le dossier personnel de la machine du dossier) ou choisi avec **Parcourir…** ;
  **Sous-dossiers compris** dessous.
- **Machine où vit le dossier** (Ce Mac) : ce Mac ou l'une des machines distantes de Herdr, pour une règle de
  navigateur sur un dossier distant.
- **Navigateur** (Ce Mac) : **par défaut** ou un navigateur et son profil, puis les liens qu'il couvre : **Tous les
  liens**, **Liens Claude**, **Plannotator** ou **Ports transférés**.
- **Compte Claude Code** : **par défaut**, un compte de la machine de l'onglet, ou un nouveau (là où Claude Code est
  installé). Dans Ce Mac, il ne s'affiche que pour un dossier de ce Mac : une ligne ne mêle jamais le navigateur de ce
  Mac et un compte distant ; dans l'onglet d'une machine distante, le formulaire n'a que le dossier et le compte.
- **Ajouter le dossier** (ou **Enregistrer** en modification) écrit chaque partie dans son propre fichier, plus les fichiers
  shell dont les règles de compte ont besoin (voir le README) et les réglages du setup pour un compte qui ne les a pas
  (`--claude-on` ; sur une machine distante sans le setup, une ligne le signale). Une case remise sur **par défaut**
  retire sa règle. Avec les deux cases sur par défaut, le bouton reste désactivé (« Choisir un navigateur ou un
  compte »). Un dossier qui n'existe pas sur cette machine est refusé. **Annuler** laisse tout tel quel.
- **Depuis un espace** : **Navigateur…** et **Compte Claude…** dans le [menu d'un espace](islands.fr.md#menus-du-clic-droit)
  ouvrent ce formulaire prérempli avec le dossier, la machine et le nom de l'espace (sur la ligne du dossier quand il en
  a une). **Navigateur…** l'ouvre dans Ce Mac, la machine d'un espace distant choisie comme machine du dossier ;
  **Compte Claude…** dans l'onglet de la machine de l'espace.

![L'onglet d'une machine distante : ses seules règles de compte Claude Code](images/volchan-herd-rules-remote.png)

**Parcourir…** déplie un explorateur de dossiers sous le champ, sur la machine du dossier (ce Mac ou une machine distante,
Windows compris) : le chemin en étapes cliquables (`build-box › ~ › code`), les dossiers des espaces ouverts sur cette
machine en raccourcis, puis les sous-dossiers (un clic entre dans un dossier, `..` remonte ; **Afficher les cachés**
ajoute les dossiers cachés). Il s'ouvre sur le dossier déjà saisi, sinon sur le dossier personnel. **Utiliser
~/code/infra** remplit le champ et le replie, **Fermer** le replie. Au clavier : ↑/↓ choisissent un dossier, Entrée y
entre, Retour arrière remonte, Échap replie l'explorateur. Une machine injoignable le signale dans l'explorateur, et le
champ reste libre.

![L'explorateur de dossiers sur une machine distante](images/volchan-herd-rules-browse.png)

#### Comptes Claude Code

Sous le tableau, là où Claude Code est installé :

- **Comptes sur {machine}** : une ligne par dossier de config Claude Code, avec son organisation, son dossier,
  **Par défaut** sur celui qui lance chaque agent qu'aucune règle ne couvre, **Mettre par défaut** sur les autres, et
  **Connecté** ou **Se connecter** (un terminal ouvre la connexion de Claude Code ; sur une machine distante, elle
  s'ouvre dans un espace de cette machine, qui doit donc être ouvert). **Connecter un autre compte** demande un nom,
  crée `~/.claude-<nom>` et ouvre la connexion. **Chercher à nouveau** relit les comptes.
  - **Réglages du setup** (ce Mac, quand Claude Code fait partie des agents) : un interrupteur par compte, activé par
    défaut, met les réglages Claude Code du setup dans ce compte ou les en retire (configure.py `--claude-accounts` ;
    `claude_accounts_off` dans setup.json garde ceux laissés de côté, et un compte trouvé plus tard les reçoit). Un
    compte qu'une règle utilise les garde : son interrupteur est verrouillé, avec l'infobulle « Utilisé par la règle
    ~/code/acme ».
- **Déjà en place** : quand autre chose choisit déjà le compte sur cette machine, une ligne par outil trouvé, avec les
  fichiers où il a été trouvé : direnv ou mise (« direnv choisit déjà le compte dans 2 dossiers »), un hook dans un
  profil shell, un outil comme claudenv, le mod Claude Accounts, des alias qui choisissent un compte par commande, un
  sélecteur de compte (cswap, caam… : en ambre, il change qui est connecté à un même dossier de config pour tous les
  dossiers) ou un `CLAUDE_CONFIG_DIR` exporté pour tous les shells (en ambre, il passe avant les règles dans les
  terminaux). Ils continuent de fonctionner. Un outil qui n'agit que dans un shell de terminal a une ligne ambre : les
  agents que Herdr lance lui-même (nouvel agent, Revive) passent à côté du shell et démarrent sur le compte par défaut
  dans ces dossiers. **Copier ses N dossiers dans les règles** ajoute ses dossiers comme règles (ses fichiers
  restent) ; le bouton disparaît une fois qu'ils y sont tous.

  ![Règles par dossier : direnv choisit déjà le compte](images/volchan-herd-claude-accounts-in-place.png)

### Apparence

Le fond d'écran et l'opacité des îlots : voir [Fond d'écran](wallpaper.fr.md).

### Mises à jour

![Une nouvelle version : ce qui change, un mod nouveau avec cette version et les fichiers modifiés ici](images/volchan-herd-updates.png)

Les nouvelles versions du setup, à lire comme une note de version (auparavant la vue installation de la fenêtre Mises à
jour). Chaque copie vérifie le dépôt du setup toutes les 10 minutes (2 minutes après un échec) ; ouvrir la section
vérifie à nouveau.

- **La version {latest} est disponible**, avec le saut « {current} → {latest} ».
- **Ce qui change** : les notes de chaque version intermédiaire, dans la langue du setup. Une note qui commence par un
  domaine (« Docker : … ») affiche le domaine en petite étiquette.
- **Nouveau avec cette version** : les mods optionnels qu'apporte la nouvelle version, chacun avec ce qu'il fait et une
  case. Les recommandés sont cochés : ils sont **installés avec la mise à jour**. Un mod décoché reste proposé dans
  [Mods](#mods).
- Une ligne dessous : « 1 fichier du setup a été modifié sur ce Mac : il est gardé et fusionné avec la nouvelle
  version » (fichiers du setup modifiés ici, mods externes compris).
- Pied de fenêtre : « Sauvegarde d'abord, rien ne redémarre » et **Mettre à jour vers {latest}**.
- **Mise à jour…** (« Sauvegarde, puis application. Rien ne redémarre »), puis **{version}, appliquée** : « Appliqué,
  déjà actif, sans redémarrer Herdr. Sauvegarde conservée », les mods **Ajouté par cette version** et les fichiers
  modifiés ici, gardés et fusionnés.
- **À jour** : la version et « Vérifié il y a 5 min », avec **Vérifier à nouveau**.
- **Impossible de vérifier le setup** : une carte rouge avec l'erreur et **Vérifier à nouveau**. Une mise à jour en
  échec affiche **Échec, rien n'a été appliqué**, l'erreur et **Réessayer**.
- Sur l'ordinateur qui publie le setup : « Cette machine publie le setup : elle a toujours la version publiée », avec
  **Ouvrir Mises à jour des mods** (la fenêtre [Mises à jour des mods](mod-updates.fr.md), pour les mods externes).

#### Conflits locaux

Quand les fichiers modifiés ici et la nouvelle version touchent les mêmes lignes :

![Un fichier modifié ici entre en conflit : la mise à jour attend la fusion](images/volchan-herd-updates-conflict.png)

- Une carte ambre vient en premier : « 1 fichier modifié ici entre en conflit avec la nouvelle version ». Rien n'a été
  modifié. Les fichiers à fusionner sont listés, avec **Résoudre avec {agent}** (l'agent principal choisi dans
  [Agents](#agents)). **Mettre à jour** est désactivé (« Fusionner d'abord le fichier modifié ici ») ; l'en-tête affiche
  « 1 conflit à fusionner avant la mise à jour » et l'entrée de la barre latérale une marque ambre.
- L'agent travaille en arrière-plan, dans un terminal à lui : **{agent} fusionne N fichiers**, « En arrière-plan.
  Mises à jour revérifie d'elle-même quand {agent} a fini. », avec **Ouvrir le terminal** et **Arrêter**. Quand il
  pose une question, **{agent} attend une réponse** : sa question attend dans son terminal.
- Une fois fini : une carte verte **Fusion prête**, le résumé de l'agent, et **Mettre à jour vers {latest}** reprend la
  fusion. Si un fichier est encore en conflit, la carte ambre revient.

<a id="machines"></a>
<a id="sauvegarde"></a>
### Général

![Général : langue, machines, dossier du setup introuvable, sauvegarde et désinstallation](images/volchan-herd-general.png)

- **Langue** : **Français** ou **English**. Chaque mod du setup se redessine aussitôt dans cette langue, et le choix est
  conservé pour les mises à jour. Certains libellés des projets d'origine des mods externes n'existent qu'en anglais (la
  page de chaque mod les signale).
- **Machines**, en lecture seule : ce Mac (ce PC, cette machine) avec ses agents de code, puis chaque machine distante
  de Herdr (ajoutée avec **Ajouter une machine**) avec les agents qui y sont installés (« Claude Code, Codex trouvés »,
  ou **Aucun agent de code trouvé**). La section interroge à nouveau chaque machine à son ouverture ; une machine qui ne
  répond pas garde sa dernière liste avec un **Ne répond pas : dernière liste connue** ambre. Les agents sont trouvés
  à l'ouverture d'un espace sur la machine ; rien ne s'ouvre de lui-même. Une deuxième ligne, discrète, dit ce qui
  suit chaque machine, parmi les mods installés : **Tout le setup** pour ce Mac quand il y a des machines distantes ;
  pour une machine distante, les blocs qui lisent la machine de l'espace affiché (Stats, Fichiers, Graphe git, Barre
  de session, Conteneurs, Pull requests, Projet GitHub, Ports), puis ce qui ne marche que sur ce Mac, quel que soit
  l'espace (« Revive, Calendrier, DevPod, Suivi des temps : sur ce Mac seulement »).
- **Dossier du setup** : seulement quand le clone du setup est introuvable, une carte rouge **Le dossier du setup est
  introuvable** (voir [Dépannage](#dépannage)). L'entrée de la barre latérale reçoit une marque rouge.
- **Sauvegarde et désinstallation** (sur les copies installées) :
  - **Config d'avant le setup** : le chemin de la sauvegarde (`~/.config/herdr-app.backup-before-volchan-herd`) et
    **Ouvrir le dossier** (Finder, Explorateur ou gestionnaire de fichiers), quand la sauvegarde existe.
  - **Désinstaller Volchan's Herd**, toujours là : « Remet la config d'avant, garde l'actuelle à côté ».
    **Désinstaller** ouvre une confirmation sous la ligne, **Revenir à la config d'avant le setup ?** : le dossier
    d'avant est remis en place, puis Herdr redémarre ; le dossier actuel est gardé à côté, dans
    `herdr-app.removed-<date>` (rien n'est supprimé) ; les ajouts du setup à Claude Code sont retirés (sur Windows,
    aussi les tâches de la garde du core, voir la section installeur du README). Choisir **Annuler** ou
    **Désinstaller et redémarrer** (**Désinstallation…** pendant l'opération). Une erreur s'affiche en rouge. Le bouton
    est désactivé pendant une installation ou tant que le dossier du setup manque.
  - Sans sauvegarde d'avant : « Pas de sauvegarde d'avant : Herdr repart de ses réglages d'origine, la config actuelle
    est gardée à côté ».

![Général avec la confirmation de désinstallation](images/volchan-herd-uninstall.png)

### Pied de fenêtre

L'indication **Échap pour fermer**, à la même hauteur dans toutes les sections, et l'action principale de la section :
**Installer N mods** dans Mods (puis l'étape de l'installation), **Ajouter un dossier** dans Règles par dossier,
**Mettre à jour vers {latest}** dans Mises à jour. Les autres actions sont dans les sections elles-mêmes (le bouton de
chaque carte d'Aperçu).

## Réglages

Tout se règle depuis la fenêtre elle-même. La langue et les choix sont stockés dans `~/.config/herdr-app/setup.json`
(`lang`, `agents`, `main_agent`, qu'une première installation remplit avec les agents trouvés, Claude Code comme
principal ; `welcomed`, posé dès que l'accueil s'est affiché, et par chaque mise à jour pour qu'une installation
existante ne le voie jamais ; `known` et `later` listent les mods déjà affichés). Le `config.json` d'un mod retiré attend dans
`data/removed-mods/` jusqu'à sa réinstallation. Les mêmes choix sont disponibles en ligne de commande : voir le
[README](../README.fr.md#ligne-de-commande).

## Dépannage

- **Les sections restent vides / « Lecture du setup… » ne disparaît pas** : la fenêtre a besoin du clone du dépôt du
  setup (le dossier d'où l'installation a été faite) et de Python 3. Si le clone a été déplacé ou supprimé, une carte
  rouge **Le dossier du setup est introuvable** remplace cette ligne dans Mods et s'affiche dans Général (« Attendu
  dans {chemin}. Sans lui, les mises à jour ne sont plus vérifiées. Le remettre en place : », la commande
  `git clone https://github.com/volchan/volchan-herd.git "<chemin>"` avec **Copier**, depuis l'adresse du clone que
  setup.json garde dans `repo` depuis cette version), l'Aperçu reçoit une ligne
  **Remettre le dossier du setup** qui y mène, et le bouton du rail sa marque ; **Désinstaller** est masqué entre-temps
  (il passe par le clone). Lancer la commande, puis rouvrir la fenêtre.
- **« Impossible de vérifier le setup »** avec « GitHub ne répond pas » : GitHub ou le réseau n'a pas répondu. La
  vérification repart d'elle-même 2 minutes plus tard ; **Vérifier à nouveau** essaie tout de suite.
- **« Base installée. Aucun agent trouvé »** : aucun agent de code pris en charge n'est dans le `PATH`. En installer
  un, puis cliquer sur **Actualiser** dans Agents.
- **Une installation affiche « Installation interrompue »** : la machine s'est mise en veille ou le processus a été
  arrêté. Rien n'a été appliqué pour les mods inachevés ; les choisir à nouveau et cliquer sur **Installer N mods**.
- **« {mod} n'a pas été téléchargé »** : le dépôt d'origine du mod n'a pas répondu (réseau, GitHub). Cliquer sur
  **Réessayer** dans un moment. Le message de git est sous **Détail technique** sur la carte.
- **Une carte d'erreur dit « Revive n'a pas pu… »** : le script de Revive a échoué. La carte dit ce qui n'a pas été
  fait ; son erreur brute est sous **Détail technique**.
- **Où sont passées Navigateurs, Comptes Claude, Connexions, Machines et Sauvegarde ?** Navigateurs et Comptes Claude
  forment maintenant [Règles par dossier](#règles-par-dossier), Connexions fait partie de l'[Aperçu](#aperçu),
  Machines et Sauvegarde sont dans [Général](#général). Les mises à jour du setup sont passées de la fenêtre Mises à
  jour à la section [Mises à jour](#mises-à-jour).

<!-- IMAGES: see volchan-herd.md -->
