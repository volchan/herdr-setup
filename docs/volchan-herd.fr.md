# Fenêtre Volchan's Herd

[English](volchan-herd.md)

La fenêtre Volchan's Herd est l'accueil du setup. Une barre latérale la partage en volets : **Aperçu** (ce qui reste à
faire, puis ce qui est déjà en place), **Agents**, **Connexions** (GitHub, agendas, capteurs), **Navigateurs** (le
navigateur qui ouvre les liens, par dossier), **Comptes Claude** (le compte Claude Code sur lequel un agent démarre,
selon le dossier), **Apparence** (fond d'écran et opacité des îlots), **Revive**, **Mods**
(les mods optionnels et leur installation), **Machines** (machines distantes) et **Sauvegarde** (le chemin du retour
vers le dossier Herdr d'avant le setup). Elle bascule aussi chaque mod du setup entre l'anglais et le français.

![La fenêtre Volchan's Herd après une première installation](images/volchan-herd-welcome.png)

## Où la trouver

- **Bouton du rail** : l'icône de paquet en bas du rail, intitulée **Volchan's Herd**, sous Conteneurs (Revive se place
  entre lui et **Mises à jour** quand il est installé). L'icône prend la couleur d'accent avec une petite marque tant
  que quelque chose reste : agents pas encore choisis, un réglage à faire (GitHub non connecté, agendas, Revive
  incomplet…), ou mods optionnels encore à décider (jamais proposés, ou remis avec **Plus tard** ; les mods réglés sur
  **Jamais** ne comptent pas). Les agents et les mods sont lus dans les fichiers du setup : la marque s'affiche même si
  la fenêtre n'a jamais été ouverte.
- **Palette de commandes** : **Wallpaper** ouvre la fenêtre directement sur son [volet Apparence](wallpaper.fr.md),
  **Revive settings** sur son [volet Revive](#revive) (titres d'entrée en anglais).
- **Depuis Revive** : **M** ou le bouton Réglages de la fenêtre [Revive](revive.fr.md) l'ouvre sur son volet Revive.
- **Depuis Mises à jour** : le bouton **Ouvrir le catalogue** et la ligne « les autres mods du setup sont dans le
  catalogue » l'ouvrent sur son [volet Mods](#mods).
- **D'elle-même**, seulement :
  - au lancement, quand une installation démarrée depuis cette fenêtre tourne encore après un rechargement : elle
    s'ouvre sur Mods, pour suivre l'installation jusqu'au bout ;
  - sous forme de **dialogue de machine distante**, plus petit, la première fois qu'un space s'ouvre sur une machine
    distante que le setup ne connaît pas encore (voir [Dialogue de machine distante](#dialogue-de-machine-distante)).

  Sinon, elle ne s'ouvre pas d'elle-même, ni après une installation ni au lancement : la marque du bouton du rail
  signale ce qui reste. Une installation qui n'a rien écrit depuis 15 minutes compte comme interrompue et ne la rouvre
  pas.

Elle s'ouvre comme une fenêtre de 960 × 720 (plus petite quand la fenêtre de l'application l'est)
au-dessus de l'application assombrie, sur **Aperçu** sauf si elle est ouverte pour un volet donné. La fermer avec
**Échap**, le bouton **x** ou un clic sur la zone assombrie autour. Ouverte depuis Revive ou Mises à jour, elle prend la même
taille.

## Prérequis

- Le setup installé avec son installeur (la fenêtre lit le clone du dépôt du setup et lance `setup/configure.py` avec
  Python 3 : `python3`, ou `python` sur Windows).
- macOS, Linux ou Windows. Les textes disent « ce Mac » sur macOS et « ce poste » ailleurs.
- La ligne GitHub a besoin de `gh` ; la ligne des capteurs a besoin du mod Stats machine ; le volet Sauvegarde a
  besoin de la sauvegarde faite à la première installation.

## Fonctionnalités

### Barre latérale

- En haut, le nom **Volchan's Herd** et la version du setup installée.
- Une entrée par volet, avec son état à droite :
  - un nombre dans une pastille d'accent : **Aperçu** compte les choses à faire, **Mods** les mods optionnels à
    décider ;
  - un point d'accent : quelque chose à faire dans ce volet (agents à choisir, GitHub ou agendas à connecter, une
    machine distante remise à plus tard) ;
  - une marque d'état : verte quand c'est réglé (agents choisis, connexions faites, Revive prêt), ambre quand
    l'installation de Revive est incomplète ou qu'aucun agent n'a été trouvé, rouge quand l'état de Revive ne peut pas
    être lu ou qu'une installation a échoué, la marque « en cours » pendant l'installation de mods.
- **Revive** s'affiche tant que [Revive](revive.fr.md) est installé ; **Sauvegarde** tant que la sauvegarde d'avant la
  première installation existe.
- Pendant une installation de mods, un petit encart en bas la suit depuis n'importe quel volet : **Installation…** et
  le mod en cours de téléchargement (ou **Copie des mods et mise en place…**), puis **N mods installés** ou
  **Installation échouée**. Le décompte des téléchargements est dans le pied de fenêtre de Mods. Un clic sur l'encart mène à **Mods**.
- **Sélecteur de langue** (infobulle **Langue des mods du setup**), en bas : choisir **EN** ou **FR**. Chaque mod du
  setup se redessine aussitôt dans cette langue, et le choix est conservé pour les mises à jour. Certains libellés des
  projets d'origine des mods externes n'existent qu'en anglais (la page de chaque mod les signale).
- Quand la fenêtre fait moins de 760 px de large, la barre ne garde que les icônes (les noms en infobulle, les états
  en petits points), et le sélecteur de langue devient un seul bouton-icône en bas : son infobulle nomme la langue
  actuelle, un clic passe à l'autre.

### En-tête

Chaque volet a son nom, une ligne d'état dessous colorée selon l'état (pour Aperçu : **Lecture du setup…**, **Base
installée. N choses à faire**, **Base installée. Aucun agent trouvé** en ambre, **Base installée. Choisir les mods
optionnels**, **Setup terminé, déjà actif** en vert, ou l'état de l'installation), et **x** pour fermer.

### Aperçu

![Aperçu avec une chose à faire](images/volchan-herd-overview.png)

- **À FAIRE** : une carte par chose qui reste, chacune avec un bouton qui y mène :
  - **Choisir les agents de ce Mac** (ou **de ce poste**), « N trouvés. Le setup règle ceux qui sont cochés » :
    **Choisir** ouvre [Agents](#agents) ;
  - les connexions qui restent : **Connecter GitHub**, **Choisir les agendas**, **Installer les capteurs**
    (facultatif) : voir [Connexions](#connexions) ;
  - **Choisir les agents de {machine}** pour une machine distante remise à plus tard : **Choisir** ouvre le dialogue
    de machine distante ;
  - **Revive** tant que son installation est incomplète (« À compléter : hooks Codex manquants ») : **Compléter**
    ouvre [Revive](#revive) ;
  - **N mods optionnels à décider**, « Installer, Plus tard ou Jamais. Plus tard garde le rappel, Jamais le retire » :
    **Voir les mods** ouvre [Mods](#mods).
- Sous la liste : « Chaque ligne mène à son volet ».
- **DÉJÀ EN PLACE** : une ligne par volet où il ne reste rien à faire, avec un résumé d'une ligne et un chevron ; un
  clic ouvre ce volet. Par exemple **Agents** « Claude Code (principal), Codex », **Connexions** « GitHub connecté.
  2 agendas actifs », **Apparence** « Image, remplit la fenêtre. Îlots à 95 % », **Revive** « Prêt · 3 agents · zsh ·
  message après redémarrage activé », **Mods** « 12 installés, 1 sur Jamais », **Machines** « build-box : Claude
  Code », **Sauvegarde** « Config d'avant le setup gardée ».
- Quand il ne reste rien : une carte verte **Tout est en place**, « Rien ne reste à faire. Les réglages se changent à
  tout moment, dans les volets à gauche », puis les mêmes lignes sous **RÉGLAGES**.

### Agents

![Le volet Agents après une première installation](images/volchan-herd-agents.png)

Les agents de code trouvés sur cette machine (Claude Code, Codex, Pi, oh-my-pi, Cursor, Gemini, Copilot, OpenCode), et
ceux avec lesquels le setup travaille.

- **Recherche des agents…** avec deux lignes provisoires pendant la recherche.
- **Un agent trouvé** : « {agent} trouvé. Le setup le règle » et un bouton **Utiliser {agent}**.
- **Plusieurs trouvés** : **Agents de ce Mac** (ou **de ce poste**), « N trouvés. Le setup règle ceux qui sont
  cochés ». Chaque ligne a une case à cocher, l'icône et le nom de l'agent, et ce que le setup apporte pour lui, par
  exemple Claude Code : « Barre de session, pages ouvertes ici, Revive » ; Codex : « Revive. Pages : lien à cliquer ».
  - Avec deux agents cochés ou plus, chaque ligne cochée reçoit un bouton radio **Principal**. L'agent principal est
    celui des actions qui n'en prennent qu'un, comme la résolution d'un conflit de mod dans
    [Mises à jour](mod-updates.fr.md).
  - **Utiliser ces N agents** applique le choix. Le bouton est désactivé, avec l'infobulle **Cocher au moins un
    agent**, quand rien n'est coché.
- **Comptes Claude Code** : avec plusieurs comptes sur la machine (voir
  [Plusieurs comptes Claude Code](../README.fr.md#plusieurs-comptes-claude-code)), la ligne de Claude Code, tant
  qu'elle est cochée, est suivie de « Comptes Claude Code trouvés : le setup s'applique à ceux qui sont cochés » et
  d'une ligne par compte : une case, son organisation et son dossier (**Pas connecté** en ambre s'il n'a pas encore de
  connexion ; l'infobulle donne le dossier). Tous sont cochés par défaut ; le setup va dans ceux qui sont cochés et
  sort des autres. Après application, une ligne sous la coche indique « Claude Code : comptes {noms} » (ou « aucun
  compte coché »).
- **Choisir le compte selon le dossier** : sous la ligne de Claude Code, quand elle est cochée, avec les règles de
  [Comptes Claude](#comptes-claude) en une étape.

  ![Agents : choisir le compte selon le dossier](images/volchan-herd-agents-folder-rules.png)

  - Avec plusieurs comptes et rien qui en choisit un selon le dossier : un interrupteur « Choisir le compte selon le
    dossier », activé par défaut. Jusqu'à trois lignes donnent un compte à un dossier (saisi ou choisi avec le bouton dossier,
    l'explorateur d'[Ajouter une règle](#comptes-claude)) ;
    **Ajouter un dossier** en ajoute une, la croix en retire une ; **Tous les autres dossiers** donne leur compte aux
    autres. **Utiliser ces N agents** (ou le bouton d'installation des mods) écrit les règles, puis « N règles par
    dossier » suit la ligne des comptes après application. Désactivé : rien n'est écrit.
  - Une autre façon choisit déjà le compte selon le dossier (direnv, mise, un hook dans un profil shell, un outil comme
    claudenv) : elle est nommée (« direnv choisit déjà le compte dans 2 dossiers ») avec les fichiers où elle a été
    trouvée, et l'interrupteur est désactivé. **Garder direnv tel quel** ne change rien ; **Copier aussi ses dossiers
    dans Herdr** les copie dans les règles (ses fichiers restent). Un outil qui n'agit que dans un shell de terminal a
    une carte ambre : les agents que Herdr lance lui-même (nouvel agent, Revive) passent à côté du shell et démarrent
    sur le compte par défaut dans ces dossiers.

    ![Agents : direnv choisit déjà le compte](images/volchan-herd-agents-direnv.png)

  - Le mod Claude Accounts est nommé de la même façon ; **Garder le mod** reste, déplacer ses dossiers dans les règles
    n'est pas encore proposé.
  - Un sélecteur de compte (cswap, caam…) change qui est connecté à un même dossier de config pour tous les dossiers :
    une carte ambre le dit, et l'interrupteur démarre désactivé (« Désactivé tant que cswap sert. Reste activable »).
  - Les alias qui choisissent un compte par commande (`alias claude-work=…`) sont listés ; ils restent. Un
    `CLAUDE_CONFIG_DIR` exporté pour tous les shells est signalé : il passe avant les règles dans les terminaux.
  - Des règles déjà posées sur cette machine : « N règles par dossier sur cette machine : à changer dans la page
    Comptes Claude » et un bouton vers cette page à la place des lignes.
  - Avec un seul compte : une question discrète « Un autre compte Claude pour certains dossiers ? » (**Non** /
    **Oui**). **Oui** demande un nom, son dossier de configuration (`~/.claude-<nom>`, modifiable) et le dossier
    concerné ; **Se connecter à ce compte** ouvre la connexion de Claude Code dans un terminal. En attendant : « Pas
    encore connecté : les agents y demanderont d'abord de se connecter ».
- **Voir les autres agents** / **Masquer les agents pas installés** affiche ou masque les agents que le setup connaît
  mais qui ne sont pas installés ici (estompés, **Pas installé**), et combien d'autres agents Herdr connaît sans réglage du setup.
- **Aucun agent** : une carte ambre **Aucun agent de code sur ce Mac** : Herdr fonctionne sans, mais Revive et la
  résolution des conflits de mods ont besoin d'un agent. **Vérifier à nouveau** relance la recherche après
  l'installation d'un agent.
- **Après application** : une coche, « {agent} réglé » ou « N agents réglés », la liste (l'agent principal marqué
  « (principal) ») et **Appliqué, déjà actif**. **Modifier** rouvre le choix. Dessous, une ligne par agent que le
  setup ne peut pas gérer complètement, par exemple « Codex : pas de barre de session ; les pages ne s'ouvrent pas
  seules, le lien reste cliquable ».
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

![Le volet Navigateurs : navigateur par défaut, exceptions par dossier et un navigateur absent](images/volchan-herd-browsers.png)

Le navigateur qui ouvre les liens qu'ouvre Herdr : pages de Claude Code et de Plannotator, ports transférés, liens des
mods (calendrier, graphe git, arborescence). Chaque machine qui fait tourner Herdr garde sa propre liste
(`~/.local/state/herdr/browsers.json`, hors du dossier du setup) : le volet ne montre que celle de ce Mac (ou de ce PC).
Les liens cliqués dans un terminal restent hors de portée : Herdr les ouvre dans le navigateur du système.

- **Navigateur par défaut** : **Navigateur du système** (le choix du système, nommé à droite) ou l'un des navigateurs
  trouvés sur cette machine, avec chacun de ses profils (famille Chromium : Chrome, Helium, Brave, Edge, Vivaldi… ;
  Firefox). Les navigateurs sont cherchés au premier affichage du volet, puis gardés ; **Chercher à nouveau** après en
  avoir installé un. Chacun montre sa propre icône, ou son initiale s'il n'en a pas.
- **Exceptions par dossier** : une ligne par exception, avec son dossier, la machine où vit le dossier, les liens
  qu'elle couvre (**Tous les liens**, **Liens Claude**, **Plannotator**, **Ports transférés**) et son navigateur et son
  profil ; le crayon la modifie, la corbeille la retire après un clic sur **Retirer**. Les sous-dossiers sont compris ;
  le dossier le plus profond gagne (à profondeur égale, un type de lien précis avant **Tous les liens**), puis le
  navigateur par défaut, puis celui du système.
- **Le dossier d'un lien** : celui du programme qui l'ouvre (Claude Code, Plannotator), sinon celui du space actif
  (ports transférés, mods). Un lien ouvert sur une machine distante porte le dossier de cette machine : une exception
  pour lui nomme la machine.
- **Navigateur absent** : quand le navigateur d'une exception n'est plus installé, sa ligne est barrée et une carte
  rouge indique « {navigateur} n'est plus installé sur ce Mac », avec **Choisir un autre** ; en attendant, ses liens
  suivent la règle suivante. L'en-tête affiche « 1 exception vise un navigateur absent » et l'entrée de la barre
  latérale un point.
- **Ajouter une exception** :

  ![Ajout d'une exception depuis le menu d'un space](images/volchan-herd-browsers-add.png)

  - **Dossier** : saisi (`~` est le dossier personnel de la machine choisie dessous) ou choisi avec **Parcourir…**,
    l'explorateur de dossiers d'[Ajouter une règle](#comptes-claude), sur cette machine (distante aussi) ;
    **Sous-dossiers compris** dessous.
  - **Machine où vit le dossier** : ce Mac ou l'une des machines distantes de Herdr.
  - **Liens** : **Tous les liens**, **Liens Claude**, **Plannotator** ou **Ports transférés**.
  - **Navigateur** : une liste des navigateurs trouvés, chaque profil sur sa ligne, **Navigateur du système** en tête.
  - Une ligne dessous compare avec les autres exceptions : « Plus profonde que ~/code (Liens Claude, Helium) : elle
    gagne pour ce dossier », « ~/code/app reste plus profonde : ses liens gardent Chrome » ou « Remplace l'exception
    déjà posée sur ce dossier pour ces liens ».
  - **Ajouter l'exception** (ou **Enregistrer** en modification) écrit la liste ; **Annuler** la laisse telle quelle.
- **Depuis un space** : **Navigateur…** dans le [menu d'un space](islands.fr.md#menus-du-clic-droit) ouvre ce volet avec
  une nouvelle exception remplie à partir du dossier et de la machine du space.
- **Essayer un dossier** : un dossier, une machine et un type de lien donnent le navigateur qui l'ouvrirait et pourquoi
  (« Exception ~/code/acme-shop (Liens Claude) », « Aucune exception : navigateur par défaut de ce Mac »).

### Comptes Claude

![La page Comptes Claude : comptes, règles par dossier et un compte non connecté](images/volchan-herd-claude-accounts.png)

Le compte Claude Code sur lequel un agent démarre, selon le dossier (voir
[Compte par dossier](../README.fr.md#compte-par-dossier)). Chaque machine a ses comptes et ses règles : une barre en
haut passe de ce Mac (ou ce PC) aux machines distantes de Herdr (macOS et Linux ; une machine sans `sh` le signale).
Les règles s'appliquent au lancement d'un agent : ceux qui tournent gardent leur compte.

- **Comptes sur {machine}** : une ligne par dossier de config Claude Code, avec son organisation, son dossier,
  **Par défaut** sur celui qui lance chaque agent qu'aucune règle ne couvre, **Mettre par défaut** sur les autres, et
  **Connecté** ou **Se connecter** (un terminal ouvre la connexion de Claude Code ; sur une machine distante, elle
  s'ouvre dans un espace de cette machine, qui doit donc être ouvert). **Connecter un autre compte** demande un nom,
  crée `~/.claude-<nom>` et ouvre la connexion. **Chercher à nouveau** relit les comptes.
- **Règles par dossier** : une ligne par règle, avec son dossier et son compte (le crayon la modifie, la corbeille la
  retire). Les sous-dossiers sont inclus ; le dossier le plus profond l'emporte, puis le compte par défaut de la
  machine. Sans règle : « Aucune règle : chaque agent démarre sur le compte par défaut ». Une règle dont le compte n'est
  pas connecté passe en ambre : « {compte} n'est pas connecté sur {machine}. Les agents lancés dans {dossier}
  demanderont d'abord de se connecter », et l'entrée de la barre latérale reçoit un point.
- **Ajouter une règle** :

  ![Ajouter une règle par dossier depuis le menu d'un space](images/volchan-herd-claude-accounts-add.png)

  - **Dossier** (saisi, `~` est le dossier personnel de la machine choisie dessous, ou choisi avec **Parcourir…**),
    **Machine du dossier** et **Compte** (les comptes de cette machine, ou un nouveau).
  - **Parcourir…** déplie un explorateur de dossiers sous le champ, sur la machine choisie dessous (ce Mac ou une
    machine distante, Windows compris) : le chemin en étapes cliquables (`build-box › ~ › code`), les dossiers des
    spaces ouverts sur cette machine en raccourcis, puis les sous-dossiers (un clic entre dans un dossier, `..`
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
- **Depuis un space** : **Compte Claude…** dans le [menu d'un space](islands.fr.md#menus-du-clic-droit) ouvre cette page
  sur la règle du dossier du space, ou une nouvelle remplie à partir de lui.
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
(ouvert depuis la palette), le volet contient une seule ligne discrète, **Revive n'est pas installé**, avec **Voir les
mods**, qui ouvre [Mods](#mods).

![Le volet Revive](images/volchan-herd-revive.png)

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
  cours de saisie ; si cet enregistrement échoue, la fenêtre reste ouverte sur ce volet avec **Message non
  enregistré**. Passer à un autre volet n'arrête pas un enregistrement en cours.

### Mods

![Le volet Mods, dont un mod avec un prérequis manquant](images/volchan-herd-optional-mods.png)

![Le bloc Réglages des mods avec Stats machine, Calendrier du jour, Saisie des temps Atiméüs et Revive](images/volchan-herd-mod-settings.png)

- **Lecture des mods installés…** jusqu'à la réponse de la vérification.
- **RÉGLAGES DES MODS**, en haut : une ligne par mod installé qui a une fenêtre de réglages (**Stats machine**,
  **Calendrier du jour**, **Saisie des temps Atiméüs**), avec son icône, son nom, un résumé d'une ligne et un chevron.
  Le résumé vient du mod (« Cette machine : 11 métriques actives sur 12 · lecture toutes les 2 s »,
  « 2 sources · 2 agendas affichés · heures de travail 09:00–18:00 », « Mise à jour à 17:15 ») ; en couleur
  d'accent, avec un point, quand quelque chose est à faire. Un mod qui n'a encore rien publié affiche sa description du
  catalogue. Un clic ferme cette fenêtre et ouvre la fenêtre de réglages du mod. Cette fenêtre s'ouvre depuis
  l'îlot du mod : quand la mise en page le masque, la ligne est atténuée et demande de l'afficher d'abord.
  **Revive**, quand il est installé, a aussi sa ligne, marquée **dans cette fenêtre** : elle ouvre le volet Revive. Le bloc est masqué quand aucun de ces
  mods n'est installé. Note : « Chaque ligne ouvre la fenêtre de réglages du mod ; celle-ci se ferme ».
- **INSTALLÉS** : les mods déjà installés, sous forme de petites pastilles (ceux qui viennent d'être installés ont une
  bordure verte).
- **À DÉCIDER** : « Proposés quand leurs prérequis sont sur cette machine », puis une grille de cartes, une par mod
  optionnel non installé, uniquement pour les mods qui fonctionnent sur ce système. Chaque carte a :
  - une icône, un nom, un identifiant et une description de deux lignes ;
  - sa provenance : **Téléchargé depuis {repo}, modifications du setup appliquées** pour les mods externes, ou
    **Mod du setup** ;
  - ses prérequis : « {outil} trouvé » en vert, « {outil} introuvable » en rouge, ou **Aucun prérequis** ;
  - un choix à trois positions **Installer** / **Plus tard** / **Jamais**.
- **Plus tard** et **Jamais** sont enregistrés tout de suite. **Installer** attend le bouton **Installer N mods**.
- Quand un prérequis manque, **Installer** est grisé (infobulle « {outil} introuvable sur ce poste ») et la carte
  démarre sur **Plus tard**. Pendant une installation, tous les choix sont verrouillés (infobulle **Une installation
  est en cours**).
- **Tous les mods optionnels sont installés** quand il n'en reste aucun. Une note rappelle que les mods sur
  **Plus tard** et **Jamais** restent dans la liste : un mod peut être installé à tout moment.
- Pied de fenêtre, tant qu'au moins un mod est sur **Installer** : le décompte « N à installer, N plus tard,
  N jamais » et **Installer N mods**.

#### Progression de l'installation

Un clic sur **Installer N mods** place une liste **INSTALLATION EN COURS** en haut du volet, une ligne par mod, dans
l'ordre de traitement : d'abord les mods fournis avec le setup, puis chaque téléchargement, puis la copie. Rien ne
redémarre ; chaque mod est actif dès qu'il est installé, et les autres volets restent ouverts pendant ce temps
(l'encart de la barre latérale suit l'installation). Les choix reviennent à la fin de l'installation.

![Installation de trois mods](images/volchan-herd-install.png)

- États d'une ligne : **En file**, **En attente du téléchargement**, **Téléchargement depuis {repo}…**,
  **Téléchargé, en attente de l'installation**, **Fourni avec le setup, prêt**, **Installation de {mod}…**, puis
  **Téléchargé depuis {repo}, modifications du setup appliquées. Déjà actif** ou **Mod du setup, installé. Déjà
  actif**.
- Le pied de fenêtre dit ce qui se passe : **Préparation…**, **Préparation des mods de base…**,
  **Téléchargement 2 sur 3 : {nom}…**, **Copie des mods et mise en place…**.
- Quand tout est fini, le pied de fenêtre indique **Tous les mods choisis sont installés et déjà actifs**.
  La liste se vide à l'ouverture d'un autre volet ; les réglages des nouveaux mods apparaissent dans l'Aperçu (et
  dans leur propre volet).
- Un mod en échec affiche **Échec, rien n'a été appliqué** avec un bouton **Réessayer**, et une carte qui explique :
  - pas de réseau : « {mod} n'a pas été téléchargé. {repo} ne répond pas : pas de connexion. Rien n'a été appliqué
    pour ce mod, les N autres sont installés. » ;
  - autre erreur : « {mod} n'a pas été installé », l'erreur, et « Rien n'a été appliqué pour ce mod. »
- Une installation sans progression pendant 15 minutes (machine en veille, processus arrêté) s'affiche ainsi :
  **Installation interrompue (machine en veille ou processus arrêté). Rien n'est perdu : relancer l'installation.**

Les agents cochés mais pas encore appliqués sont enregistrés en même temps que les mods.

### Machines

Les machines distantes que le setup a rencontrées. Une machine remise à plus tard s'affiche d'abord, sous forme de
carte **Choisir les agents de {machine}** avec **Choisir**. Puis une ligne par machine dont le choix est noté : son
nom, « {agents}. Choix noté » ou **Aucun agent. Le space fonctionne sans**, et un bouton **Modifier** (ou **Vérifier à
nouveau**) qui ouvre le dialogue de machine distante. Sans aucune : **Aucune machine distante**. Une ligne rappelle
qu'un space ouvert sur une machine distante demande ses agents une fois, et que le choix est seulement noté : rien ne
s'y installe.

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

![Le volet Sauvegarde avec la confirmation de désinstallation](images/volchan-herd-uninstall.png)

### Pied de fenêtre

L'indication **Échap pour fermer**, à la même hauteur dans tous les volets. Seul Mods y ajoute quelque chose :
**Installer N mods** avec le décompte des choix, puis l'étape de l'installation, puis **Tous les mods choisis sont
installés et déjà actifs**. Les autres actions sont dans les volets eux-mêmes (le bouton de chaque carte d'Aperçu).

### Dialogue de machine distante

Une fenêtre plus petite (640 × 480) qui s'ouvre la première fois qu'un space tourne sur une machine distante (ajoutée
avec **Ajouter une machine**) que le setup ne connaît pas encore. Elle demande avec quels agents de cette machine le
setup travaille, une fois par machine et par session.

![Dialogue de machine distante](images/volchan-herd-remote.png)

- En-tête : une icône de serveur, **Premier lancement sur {machine}** (ou « Recherche des agents sur {machine}… »),
  une pastille avec le nom de la machine (infobulle **Machine distante**) et le sélecteur de langue.
- **Le choix est seulement noté : rien ne s'installe ni ne change, ni sur cette machine ni ici.**
- La même carte d'agents que dans [Agents](#agents), pour cette machine (« Agents de {machine} »). Pendant la
  recherche : **Le space est déjà ouvert, rien n'attend ce choix**. Aucun trouvé : **Aucun agent de code sur
  {machine}**, « Le space fonctionne sans. Une fois un agent installé sur cette machine, Vérifier à nouveau le
  trouve. »
- Pied de fenêtre : **Plus tard** et **Utiliser {agent}** / **Utiliser ces N agents** ; sans agent : **Vérifier à
  nouveau** et **Fermer**.
- **Plus tard**, **Échap**, **x** ou un clic sur la zone assombrie sans choix le remet à plus tard : une carte
  **Choisir les agents de {machine}** attend alors dans Aperçu et dans Machines.

## Réglages

Tout se règle depuis la fenêtre elle-même. La langue et les choix sont stockés dans `~/.config/herdr-app/setup.json`
(`lang`, `agents`, `main_agent`, `later`, `never`). Les mêmes choix sont disponibles en ligne de commande : voir le
[README](../README.fr.md#ligne-de-commande).

## Dépannage

- **Les volets restent vides / « Lecture du setup… » ne disparaît pas** : la fenêtre a besoin du clone du dépôt du
  setup (le dossier d'où l'installation a été faite) et de Python 3. Si le clone a été déplacé ou supprimé, le cloner
  à nouveau et relancer l'installeur.
- **« Base installée. Aucun agent trouvé »** : aucun agent de code pris en charge n'est dans le `PATH`. En installer
  un, puis cliquer sur **Vérifier à nouveau** dans Agents.
- **Une installation affiche « Installation interrompue »** : la machine s'est mise en veille ou le processus a été
  arrêté. Rien n'a été appliqué pour les mods inachevés ; les choisir à nouveau et cliquer sur **Installer N mods**.
- **« {mod} n'a pas été téléchargé »** : le dépôt d'origine du mod n'a pas répondu. Vérifier la connexion, puis
  cliquer sur **Réessayer**.
- **Pas de volet Sauvegarde** : la sauvegarde d'avant la première installation est absente, il n'y a donc rien à
  restaurer depuis cette fenêtre.

<!-- IMAGES: see volchan-herd.md -->
