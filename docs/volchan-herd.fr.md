# Fenêtre Volchan's Herd

[English](volchan-herd.md)

La fenêtre Volchan's Herd est l'accueil du setup. Une barre latérale la partage en sections : **Aperçu** (ce qui reste à
faire, puis ce qui est déjà en place), **Agents**, **Connexions** (GitHub, agendas, capteurs), **Navigateurs** (le
navigateur qui ouvre les liens, par dossier), **Comptes Claude** (le compte Claude Code sur lequel un agent démarre,
selon le dossier), **Apparence** (fond d'écran et opacité des îlots), **Revive**, **Mods**
(les mods optionnels et leur installation), **Machines** (machines distantes et leurs agents, en lecture seule) et **Sauvegarde** (le chemin du retour
vers le dossier Herdr d'avant le setup). Elle bascule aussi chaque mod du setup entre l'anglais et le français.

## Accueil

Au premier lancement de Herdr après une première installation, la fenêtre s'ouvre une fois d'elle-même, sur un seul
écran de 720 de large : la seule fenêtre spontanée du setup. Son en-tête dit **Base installée, déjà active**. **Déjà
fait** liste la disposition islands, le thème et la police, les agents trouvés et appliqués par l'installeur (Claude
Code comme principal quand il est là ; **Modifier** ouvre [Agents](#agents) dans la fenêtre complète) et la
sauvegarde de la config d'avant. **Mods proposés pour ce Mac** (ce PC, cette machine) montre chaque mod optionnel sur
deux colonnes, chacun avec sa ligne de prérequis, ou ce qu'il apporte quand il n'a besoin de rien ; les recommandés
sont cochés (Arborescence de fichiers, Graphe git, Stats machine, Barre de session Claude Code, Pull requests, Titres
automatiques, Revive, et Calendrier du jour sur un Mac ou sur un PC avec Outlook classique), ceux dont les prérequis
manquent ne peuvent pas l'être. **Installer N mods** lance l'installation et ouvre la fenêtre complète sur
[Mods](#mods), qui la suit ; **Plus tard** et **Échap** ferment simplement. Il est noté comme vu dès qu'il s'affiche
(`welcomed` dans setup.json) : il ne revient jamais, et une installation existante mise à jour vers cette version ne
le voit pas.

![L'accueil après une première installation](images/volchan-herd-welcome.png)

## Où la trouver

- **Bouton du rail** : l'icône de paquet en bas du rail, intitulée **Volchan's Herd**, sous Conteneurs (Revive se place
  entre lui et **Mises à jour** quand il est installé). L'icône prend la couleur d'accent avec une petite marque tant
  que quelque chose reste : agents pas encore choisis, un réglage à faire (GitHub non connecté, agendas, Revive
  incomplet…), ou nouveaux mods optionnels (ajoutés par une version et pas encore affichés dans [Mods](#mods) ; un mod
  non coché ne compte jamais). Les agents et les mods sont lus dans les fichiers du setup : la marque s'affiche même si
  la fenêtre n'a jamais été ouverte.
- **Palette de commandes** : **Wallpaper** ouvre la fenêtre directement sur sa [section Apparence](wallpaper.fr.md),
  **Revive settings** sur sa [section Revive](#revive) (titres d'entrée en anglais).
- **Depuis Revive** : **M** ou le bouton Réglages de la fenêtre [Revive](revive.fr.md) l'ouvre sur sa section Revive.
- **Depuis Mises à jour** : le bouton **Ouvrir Mods** et la ligne « les autres mods du setup sont dans Mods »
  l'ouvrent sur sa [section Mods](#mods).
- **D'elle-même**, seulement au lancement : une fois sur son [accueil](#accueil) au premier lancement après une
  première installation, et quand une installation démarrée depuis cette fenêtre tourne encore après un
  rechargement (elle s'ouvre sur Mods, pour suivre l'installation jusqu'au bout). Sinon, elle ne s'ouvre pas
  d'elle-même, ni après une installation, ni au lancement, ni quand un espace s'ouvre sur une machine distante : la
  marque du bouton du rail signale ce qui reste. Une installation qui n'a rien écrit depuis 15 minutes compte comme interrompue et ne la rouvre
  pas.

Elle s'ouvre comme une fenêtre de 960 × 720 (plus petite quand la fenêtre de l'application l'est)
au-dessus de l'application assombrie, sur **Aperçu** sauf si elle est ouverte pour une section donnée. La fermer avec
**Échap**, le bouton **x** ou un clic sur la zone assombrie autour. Ouverte depuis Revive ou Mises à jour, elle prend la même
taille.

## Prérequis

- Le setup installé avec son installeur (la fenêtre lit le clone du dépôt du setup et lance `setup/configure.py` avec
  Python 3 : `python3`, ou `python` sur Windows).
- macOS, Linux ou Windows. Les textes disent « ce Mac » sur macOS, « ce PC » sur Windows et « cette machine » sur Linux.
- La ligne GitHub a besoin de `gh` ; la ligne des capteurs a besoin du mod Stats machine ; la section Sauvegarde a
  besoin de la sauvegarde faite à la première installation.

## Fonctionnalités

### Barre latérale

- En haut, le nom **Volchan's Herd** et la version du setup installée.
- Une entrée par section, avec son état à droite :
  - un nombre dans une pastille d'accent : **Aperçu** compte les choses à faire, **Mods** les nouveaux mods
    optionnels ;
  - un point d'accent : quelque chose à faire dans cette section (agents à choisir, GitHub ou agendas à connecter) ;
  - une marque d'état : verte quand c'est réglé (agents choisis, connexions faites, Revive prêt), ambre quand
    l'installation de Revive est incomplète ou qu'aucun agent n'a été trouvé, rouge quand l'état de Revive ne peut pas
    être lu ou qu'une installation a échoué, la marque « en cours » pendant l'installation de mods.
- **Revive** s'affiche tant que [Revive](revive.fr.md) est installé ; **Sauvegarde** tant que la sauvegarde d'avant la
  première installation existe.
- Pendant une installation de mods, un petit encart en bas la suit depuis n'importe quella section : **Installation…** et
  le mod en cours de téléchargement (ou **Copie des mods et mise en place…**), puis **N mods installés** ou
  **Installation échouée**. Le décompte des téléchargements est dans le pied de fenêtre de Mods. Un clic sur l'encart mène à **Mods**.
- **Sélecteur de langue** (infobulle **Langue des mods du setup**), en bas : choisir **EN** ou **FR**. Chaque mod du
  setup se redessine aussitôt dans cette langue, et le choix est conservé pour les mises à jour. Certains libellés des
  projets d'origine des mods externes n'existent qu'en anglais (la page de chaque mod les signale).
- Quand la fenêtre fait moins de 760 px de large, la barre ne garde que les icônes (les noms en infobulle, les états
  en petits points), et le sélecteur de langue devient un seul bouton-icône en bas : son infobulle nomme la langue
  actuelle, un clic passe à l'autre.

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
    (facultatif) : voir [Connexions](#connexions) ;
  - **Revive** tant que son installation est incomplète (« À compléter : hooks Codex manquants ») : **Compléter**
    ouvre [Revive](#revive) ;
  - **N nouveaux mods**, « Ajoutés par la dernière version. Rien ne s'installe sans être coché » : **Voir les mods**
    ouvre [Mods](#mods), qui les marque comme vus.
- Sous la liste : « Chaque ligne mène à sa section ».
- **DÉJÀ EN PLACE** : une ligne par section où il ne reste rien à faire, avec un résumé d'une ligne et un chevron ; un
  clic ouvre cette section. Par exemple **Agents** « Claude Code (principal), Codex », **Connexions** « GitHub connecté.
  2 agendas actifs », **Apparence** « Image, remplit la fenêtre. Îlots à 95 % », **Revive** « Prêt · 3 agents · zsh ·
  message après redémarrage activé », **Mods** « 12 installés », **Machines** « build-box : Claude
  Code », **Sauvegarde** « Config d'avant le setup gardée ».
- Quand il ne reste rien : une carte verte **Tout est en place**, « Rien ne reste à faire. Les réglages se changent à
  tout moment, dans les sections à gauche », puis les mêmes lignes sous **RÉGLAGES**.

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
    de mod dans [Mises à jour](mod-updates.fr.md).
  - **Appliquer** n'apparaît que quand le choix diffère de celui appliqué. Le bouton est désactivé, avec l'infobulle
    **Cocher au moins un agent**, quand rien n'est coché. Après **Modifier** sans rien changer, **Annuler** revient en
    arrière.
- **La ligne de Claude Code** : sous la ligne de Claude Code, une ligne sur ses comptes ici et un bouton ; comptes,
  règles et réglages du setup par compte sont dans [Comptes Claude](#comptes-claude).
  - « 2 comptes Claude Code · Acme par défaut, 2 règles par dossier » (ou « 1 compte : Acme »), **Gérer** ouvre
    Comptes Claude.
  - Plusieurs comptes et aucune règle : « Tous les agents démarrent sur Acme », **Donner un compte à un dossier**
    ouvre Comptes Claude sur une nouvelle règle.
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

### Connexions

Une carte par connexion dont les mods installés ont besoin, avec une icône, un titre, un court texte et un bouton.
Une connexion faite affiche une coche verte à la place. Une carte ajoutée par un mod qui vient d'être installé porte
une pastille **nouveau** ; les cartes facultatives portent **Facultatif**. Sans aucun de ces mods : « GitHub, les
agendas et les capteurs s'affichent ici une fois leurs mods installés ».

| Carte | Affichée quand | Bouton | État terminé |
|-------|----------------|--------|--------------|
| **Connecter GitHub** | `gh` est installé et Pull requests ou Projet GitHub est installé, mais `gh` n'est pas connecté | **Connecter** : ferme la fenêtre et ouvre en bas un terminal qui lance `gh auth login` | **GitHub connecté** |
| **Choisir les agendas** | Calendrier du jour est installé | **Choisir** : ouvre la fenêtre de réglage des agendas | **N agendas actifs**, bouton **Modifier** |
| **Installer les capteurs** (facultatif) | Stats machine est installé et les outils de température et de ventilateurs manquent (`macmon` et iSMC sur macOS, `sensors` sur Linux, LibreHardwareMonitor sur Windows) | **Installer** : demande le mot de passe administrateur | S'ils ont été refusés dans Stats machine : **Capteurs pas installés**, une ligne discrète |

### Navigateurs

![La section Navigateurs : navigateur par défaut, règles par dossier et un navigateur absent](images/volchan-herd-browsers.png)

Le navigateur qui ouvre les liens qu'ouvre Herdr : pages de Claude Code et de Plannotator, ports transférés, liens des
mods (calendrier, graphe git, arborescence). Chaque machine qui fait tourner Herdr garde sa propre liste
(`~/.local/state/herdr/browsers.json`, hors du dossier du setup) : la section ne montre que celle de ce Mac (ou de ce PC).
Les liens cliqués dans un terminal restent hors de portée : Herdr les ouvre dans le navigateur du système.

- **Navigateur par défaut** : **Navigateur du système** (le choix du système, nommé à droite) ou l'un des navigateurs
  trouvés sur cette machine, avec chacun de ses profils (famille Chromium : Chrome, Helium, Brave, Edge, Vivaldi… ;
  Firefox). Les navigateurs sont cherchés au premier affichage de la section, puis gardés ; **Chercher à nouveau** après en
  avoir installé un. Chacun montre sa propre icône, ou son initiale s'il n'en a pas.
- **Règles par dossier** : une ligne par règle, avec son dossier, la machine où vit le dossier, les liens
  qu'elle couvre (**Tous les liens**, **Liens Claude**, **Plannotator**, **Ports transférés**) et son navigateur et son
  profil ; le crayon la modifie, la corbeille la retire après un clic sur **Retirer**. Les sous-dossiers sont compris ;
  le dossier le plus profond gagne (à profondeur égale, un type de lien précis avant **Tous les liens**), puis le
  navigateur par défaut, puis celui du système.
- **Le dossier d'un lien** : celui du programme qui l'ouvre (Claude Code, Plannotator), sinon celui de l'espace actif
  (ports transférés, mods). Un lien ouvert sur une machine distante porte le dossier de cette machine : une règle
  pour lui nomme la machine.
- **Navigateur absent** : quand le navigateur d'une règle n'est plus installé, sa ligne est barrée et une carte
  rouge indique « {navigateur} n'est plus installé sur ce Mac », avec **Choisir un autre** ; en attendant, ses liens
  suivent la règle suivante. L'en-tête affiche « 1 règle vise un navigateur absent » et l'entrée de la barre
  latérale un point.
- **Ajouter une règle** :

  ![Ajout d'une règle depuis le menu d'un espace](images/volchan-herd-browsers-add.png)

  - **Dossier** : saisi (`~` est le dossier personnel de la machine choisie dessous) ou choisi avec **Parcourir…**,
    l'explorateur de dossiers d'[Ajouter une règle](#comptes-claude), sur cette machine (distante aussi) ;
    **Sous-dossiers compris** dessous.
  - **Machine où vit le dossier** : ce Mac ou l'une des machines distantes de Herdr.
  - **Liens** : **Tous les liens**, **Liens Claude**, **Plannotator** ou **Ports transférés**.
  - **Navigateur** : une liste des navigateurs trouvés, chaque profil sur sa ligne, **Navigateur du système** en tête.
  - Une ligne dessous compare avec les autres règles : « Plus profonde que ~/code (Liens Claude, Helium) : elle
    gagne pour ce dossier », « ~/code/app reste plus profonde : ses liens gardent Chrome » ou « Remplace la règle
    déjà posée sur ce dossier pour ces liens ».
  - **Ajouter la règle** (ou **Enregistrer** en modification) écrit la liste ; **Annuler** la laisse telle quelle.
- **Depuis un espace** : **Navigateur…** dans le [menu d'un espace](islands.fr.md#menus-du-clic-droit) ouvre cette section avec
  une nouvelle règle remplie à partir du dossier et de la machine de l'espace.
- **Essayer un dossier** : un dossier, une machine et un type de lien donnent le navigateur qui l'ouvrirait et pourquoi
  (« Règle ~/code/acme-shop (Liens Claude) », « Aucune règle : navigateur par défaut de ce Mac »).

### Comptes Claude

![La page Comptes Claude : comptes avec leurs réglages du setup, règles par dossier](images/volchan-herd-claude-accounts.png)

Le compte Claude Code sur lequel un agent démarre, selon le dossier (voir
[Compte par dossier](../README.fr.md#compte-par-dossier)). Chaque machine a ses comptes et ses règles : une barre en
haut passe de ce Mac (ou ce PC) aux machines distantes de Herdr (macOS et Linux ; une machine sans `sh` le signale).
Les règles s'appliquent au lancement d'un agent : ceux qui tournent gardent leur compte. La section, sa ligne dans
l'Aperçu et chaque machine de la barre n'apparaissent que là où Claude Code est installé ou un fichier de
règles existe (ou pour la machine d'un espace dont le menu l'a ouverte).

- **Comptes sur {machine}** : une ligne par dossier de config Claude Code, avec son organisation, son dossier,
  **Par défaut** sur celui qui lance chaque agent qu'aucune règle ne couvre, **Mettre par défaut** sur les autres, et
  **Connecté** ou **Se connecter** (un terminal ouvre la connexion de Claude Code ; sur une machine distante, elle
  s'ouvre dans un espace de cette machine, qui doit donc être ouvert). **Connecter un autre compte** demande un nom,
  crée `~/.claude-<nom>` et ouvre la connexion. **Chercher à nouveau** relit les comptes.
  - **Réglages du setup** (ce Mac, quand Claude Code fait partie des agents) : un interrupteur par compte, activé par
    défaut, met les réglages Claude Code du setup dans ce compte ou les en retire (configure.py `--claude-accounts` ;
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

  ![Comptes Claude : direnv choisit déjà le compte](images/volchan-herd-claude-accounts-in-place.png)

- **Règles par dossier** : une ligne par règle, avec son dossier et son compte (le crayon la modifie, la corbeille la
  retire). Les sous-dossiers sont inclus ; le dossier le plus profond l'emporte, puis le compte par défaut de la
  machine. Sans règle : « Aucune règle : chaque agent démarre sur le compte par défaut ». Une règle dont le compte n'est
  pas connecté passe en ambre : « {compte} n'est pas connecté sur {machine}. Les agents lancés dans {dossier}
  demanderont d'abord de se connecter », et l'entrée de la barre latérale reçoit un point.
- **Ajouter une règle** :

  ![Ajouter une règle par dossier depuis le menu d'un espace](images/volchan-herd-claude-accounts-add.png)

  - **Dossier** (saisi, `~` est le dossier personnel de la machine choisie dessous, ou choisi avec **Parcourir…**),
    **Machine du dossier** et **Compte** (les comptes de cette machine, ou un nouveau).
  - **Parcourir…** déplie un explorateur de dossiers sous le champ, sur la machine choisie dessous (ce Mac ou une
    machine distante, Windows compris) : le chemin en étapes cliquables (`build-box › ~ › code`), les dossiers des
    espaces ouverts sur cette machine en raccourcis, puis les sous-dossiers (un clic entre dans un dossier, `..`
    remonte ; **Afficher les cachés** ajoute les dossiers cachés). Il s'ouvre sur le dossier déjà saisi, sinon sur le
    dossier personnel. **Utiliser ~/code/infra** remplit le champ et le replie, **Fermer** le replie. Au clavier :
    ↑/↓ choisissent un dossier, Entrée y entre, Retour arrière remonte, Échap replie l'explorateur. Une machine
    injoignable le signale dans l'explorateur, et le champ reste libre.

    ![L'explorateur de dossiers d'une règle sur une machine distante](images/volchan-herd-claude-accounts-browse.png)

  - Une ligne compare avec les règles en place : « Aujourd'hui, les agents y démarrent sur Personal, d'après la règle
    ~/work », « Aucune règle au-dessus de ce dossier… » ou « Une règle couvre déjà ce dossier : l'enregistrer la
    remplace ». Un dossier qui n'existe pas sur cette machine est refusé.
  - **Ajouter la règle** (ou **Enregistrer**) écrit les règles et les fichiers shell (voir le README), et donne les
    réglages du setup à un compte qui ne les a pas (`--claude-on` ; sur une machine distante sans le setup, une ligne
    le signale).
- **Depuis un espace** : **Compte Claude…** dans le [menu d'un espace](islands.fr.md#menus-du-clic-droit) ouvre cette page
  sur la règle du dossier de l'espace, ou une nouvelle remplie à partir de lui.
- **Autres façons trouvées** : une ligne nomme une autre façon qui règle aussi un compte (direnv, mise, un hook, un
  outil), un alias qui choisit un compte par commande, un sélecteur de compte, ou un `CLAUDE_CONFIG_DIR` exporté pour
  tous les shells.
- **Essayer un dossier** : un dossier donne le compte qu'utiliserait un agent lancé là, et pourquoi (« D'après la règle
  ~/work/acme », « Compte par défaut de ce Mac »).

### Apparence

Le fond d'écran et l'opacité des îlots : voir [Fond d'écran](wallpaper.fr.md).

### Revive

Les réglages de [Revive](revive.fr.md), ouverts depuis son entrée de la barre latérale, l'entrée **Revive settings**
de la palette, ou **M** dans la fenêtre Revive. **Échap** ferme la fenêtre (dans un champ de texte, **Échap** quitte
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
    un lien **Volchan's Herd** qui revient ici. Celui de **Revive** ouvre la section Revive.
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

### Machines

Les machines distantes de Herdr (ajoutées avec **Ajouter une machine**), en lecture seule : rien à choisir, et rien ne
s'ouvre quand un espace démarre sur l'une d'elles. Une ligne par machine : son nom et les agents de code qui y sont
installés, « Claude Code, Codex trouvés » (ou **Aucun agent de code trouvé**). La section interroge à nouveau chaque
machine à son ouverture ; la dernière liste connue s'affiche en attendant, et une machine qui ne répond pas la garde
avec un **Ne répond pas : dernière liste connue** ambre. Sans aucune : **Aucune machine distante**. Une ligne rappelle
que les agents sont trouvés à l'ouverture d'un espace sur la machine.

### Sauvegarde

Affichée quand la sauvegarde faite avant la première installation existe
(`~/.config/herdr-app.backup-before-volchan-herd`).

- Le chemin de la sauvegarde, « Config Herdr d'avant le setup, copiée avant tout changement, jamais effacée », et
  **Ouvrir le dossier** (l'ouvre dans le Finder, l'Explorateur ou le gestionnaire de fichiers).
- **Désinstaller le setup** (rouge) ouvre une carte de confirmation, **Revenir à la config d'avant le setup ?** : le
  dossier d'avant est remis en place, puis Herdr redémarre ; le dossier actuel est gardé à côté, dans
  `herdr-app.removed-<date>` (rien n'est supprimé) ; les ajouts du setup à Claude Code sont retirés (sur Windows, aussi
  les tâches de la garde du core, voir la section installeur du README). Choisir **Annuler** ou
  **Désinstaller et redémarrer** (**Désinstallation…** pendant l'opération). Une erreur s'affiche en rouge à côté du
  bouton. Le bouton est désactivé pendant une installation.

![La section Sauvegarde avec la confirmation de désinstallation](images/volchan-herd-uninstall.png)

### Pied de fenêtre

L'indication **Échap pour fermer**, à la même hauteur dans toutes les sections. Seul Mods y ajoute quelque chose :
**Installer N mods** avec le décompte des choix, puis l'étape de l'installation, puis **Tous les mods choisis sont
installés et déjà actifs**. Les autres actions sont dans les sections elles-mêmes (le bouton de chaque carte d'Aperçu).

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
  rouge **Le dossier du setup est introuvable** remplace cette ligne dans Mods et s'affiche dans Sauvegarde (« Attendu
  dans {chemin}. Sans lui, les mises à jour ne sont plus vérifiées. Le remettre en place : », la commande
  `git clone https://github.com/volchan/volchan-herd.git "<chemin>"` avec **Copier**, depuis l'adresse du clone que
  setup.json garde dans `repo` depuis cette version), l'Aperçu reçoit une ligne
  **Remettre le dossier du setup** qui y mène, et le bouton du rail sa marque ; **Désinstaller** est masqué entre-temps
  (il passe par le clone). Lancer la commande, puis rouvrir la fenêtre.
- **« Base installée. Aucun agent trouvé »** : aucun agent de code pris en charge n'est dans le `PATH`. En installer
  un, puis cliquer sur **Actualiser** dans Agents.
- **Une installation affiche « Installation interrompue »** : la machine s'est mise en veille ou le processus a été
  arrêté. Rien n'a été appliqué pour les mods inachevés ; les choisir à nouveau et cliquer sur **Installer N mods**.
- **« {mod} n'a pas été téléchargé »** : le dépôt d'origine du mod n'a pas répondu (réseau, GitHub). Cliquer sur
  **Réessayer** dans un moment. Le message de git est sous **Détail technique** sur la carte.
- **Une carte d'erreur dit « Revive n'a pas pu… »** : le script de Revive a échoué. La carte dit ce qui n'a pas été
  fait ; son erreur brute est sous **Détail technique**.
- **Pas de section Sauvegarde** : la sauvegarde d'avant la première installation est absente, il n'y a donc rien à
  restaurer depuis cette fenêtre.

<!-- IMAGES: see volchan-herd.md -->
