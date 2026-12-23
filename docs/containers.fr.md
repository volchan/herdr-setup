# Conteneurs

[English](containers.md)

La fenêtre Conteneurs gère les conteneurs de la machine du space courant, que ce soit cet ordinateur ou une machine
distante, quel que soit ce qui les fait tourner : OrbStack, Docker Desktop ou un moteur Docker. Conteneurs groupés par
projet Compose, leurs logs et détails, images, volumes, réseaux, utilisation du disque et le moteur lui-même. Les
terminaux et les logs s'ouvrent comme des panes Herdr dans le space courant, sur la même machine. Elle fait partie du
setup de base (elle s'appelait Docker avant de gérer OrbStack ; une mise à jour la renomme sur place).

![La fenêtre Conteneurs, onglet Conteneurs, avec des projets Compose et leurs conteneurs](images/containers-containers.png)

## Où la trouver

- **Bouton du rail** : en bas du rail, avec l'icône du moteur : une orbite pour OrbStack, la marque Docker sinon. Son
  libellé nomme le moteur et sa version : « OrbStack 2.2.5 », « Docker Desktop 4.37.1 » ou « Docker Engine 29.1.2 ».
  Il n'apparaît que si la machine du space affiché a la commande `docker` (ou, pour un devcontainer sans Docker, si cet
  ordinateur l'a). Il suit le space affiché : après un passage sur un space d'une autre machine, le bouton suit cette
  machine.
- Quand une mise à jour du moteur est disponible pour cette machine, le bouton porte un point d'accent et son
  libellé indique « {moteur} {version} disponible », par exemple « OrbStack 2.2.5 disponible ».

### Quel moteur

La fenêtre et le bouton reconnaissent ce qui fait tourner les conteneurs sur chaque machine, sans interroger le moteur :

- **OrbStack** (macOS) : le contexte Docker courant est `orbstack`, ou `/var/run/docker.sock` pointe dans OrbStack, ou
  le moteur se présente comme OrbStack, ou la commande `orb` est là et aucun autre moteur n'est utilisé.
- **Docker Desktop** (macOS, Windows, Linux) : le contexte est `desktop-linux`, le socket pointe dans `~/.docker`, ou
  la commande `docker desktop` répond.
- **Docker Engine** : tout le reste (serveurs Linux, directement, en rootless ou via `sudo`).

La version vient de l'application OrbStack (ou de `orb version`), de `docker desktop version` ou du moteur.

La fenêtre s'ouvre au-dessus de l'application assombrie et peut être déplacée par son en-tête. **Échap** ferme
d'abord une confirmation ouverte, puis la fenêtre. Un clic sur la zone assombrie la ferme aussi.

## Prérequis

- La CLI Docker sur la machine du space : OrbStack ou Docker Desktop sous macOS, Docker Desktop sous Windows, Docker
  Engine sous Linux.
- Facultatif, pour les fonctionnalités correspondantes : Docker Compose, `buildx` (builds), Docker Model Runner
  (modèles), la commande `docker desktop` (redémarrage, arrêt et mises à jour de Docker Desktop), la commande `orb`
  d'OrbStack (démarrage, redémarrage, arrêt et mises à jour d'OrbStack).
- Les machines distantes sont atteintes via Herdr (ajoutées avec **Ajouter une machine**).
- Le moteur doit être joignable par l'utilisateur courant : par son appartenance au groupe `docker`, par Docker rootless
  ou par `sudo docker` sans mot de passe. La fenêtre détermine seule le cas qui s'applique.

## Fonctionnalités

### En-tête et pied de fenêtre

- L'icône du moteur (orbite pour OrbStack, Docker sinon), **Conteneurs**, une pastille de machine (« mac », **cette machine** ou le nom de la machine) avec
  **locale**, **distante** ou **hôte du devcontainer {nom}**, et une pastille ambre **via sudo** ou **rootless**
  quand le moteur est atteint de cette façon.
- Une pastille d'état (**Moteur actif** en vert, **Absent**, **Arrêté**, **Accès refusé**, **Injoignable** ou
  **Recherche…**) et le moteur avec sa version, par exemple « Docker Desktop 4.37.1 », « OrbStack 2.2.5 » ou
  « Docker Engine 29.1.2 ».
- **Actualiser** (flèches circulaires) et **Échap** (infobulle **Fermer**).
- À gauche, cinq sections avec leur compteur : **Conteneurs** (« en cours/total »), **Images**, **Volumes**,
  **Réseaux**, **Système**. Elles sont grisées tant que le moteur ne tourne pas.
- Pied de fenêtre : **En direct** (point vert), « 12 conteneurs · 5 en cours », CPU total. À droite, le résultat de la dernière
  action pendant 6 secondes (vert, ou rouge pour une erreur), ou l'indication **Terminal et logs : nouveau pane Herdr
  sur la machine du space**.
- Les actions destructrices demandent une confirmation dans une petite boîte de dialogue (**Annuler** et un
  bouton rouge **Supprimer**, **Down**, **Nettoyer** ou **Arrêter**). **Échap** ou un clic à l'extérieur annule.

### Barre de mise à jour

Quand le rail a trouvé une mise à jour du moteur pour cette machine, une barre d'accent sous l'en-tête indique
« OrbStack {version} est disponible. » (« (Homebrew) » quand Homebrew l'a installé), « Docker Desktop {version} est
disponible. » ou « Docker {version} est disponible (apt). » avec un bouton **Mettre à jour** (**Mise à jour…**
pendant l'exécution).

![La fenêtre Conteneurs avec sa barre de mise à jour au-dessus des sections ; le rail est visible à gauche](images/containers-update.png)

- OrbStack : demande **Mettre à jour OrbStack vers {version} ?** (OrbStack redémarre ; les conteneurs en cours
  s'arrêtent et redémarrent selon leur politique), puis ouvre un pane qui exécute `brew upgrade --cask --greedy orbstack`
  quand le cask Homebrew l'a installé, `orb update` sinon. La version installée est comparée au flux de mises à jour
  d'OrbStack (celui que suit Homebrew).

- Docker Desktop : demande **Mettre à jour Docker Desktop vers {version} ?** (il télécharge la mise à jour puis
  redémarre ; les conteneurs en cours s'arrêtent et redémarrent selon leur politique), puis annonce « Docker Desktop
  est à jour, il redémarre ».
- Docker Engine sous Linux : ouvre un pane sur la machine qui exécute la mise à niveau `apt-get` ou `dnf`, où `sudo`
  demande le mot de passe.

Le rail cherche les mises à jour au plus une fois par heure et par machine.

![OrbStack sur cet ordinateur : l'icône d'orbite dans le rail et l'en-tête, « OrbStack 2.2.1 » et sa barre de mise à jour](images/containers-orbstack.png)

### Conteneurs

- **Conteneurs**, un filtre **Tous N** / **En cours N** / **Arrêtés N**, un champ **Filtrer** (nom ou image), et
  **Nettoyer les arrêtés** quand certains sont arrêtés (demande « Supprimer les conteneurs arrêtés ? »).
- Colonnes **Nom**, **Image**, **Ports**, **CPU**, **Mémoire**, **Actions**. La liste s'actualise toutes les 4
  secondes ; la dernière liste est conservée par machine, si bien que la réouverture est instantanée.
- **Projets Compose** : les conteneurs sont groupés par projet, « Sans projet » en dernier. Un clic sur l'en-tête d'un
  groupe le replie. L'en-tête affiche « Compose · 3 conteneurs · 2 en cours » et des actions : **Logs du projet dans un
  pane**, **Redémarrer le projet**, **Arrêter le projet** / **Démarrer le projet**, **Down : supprimer les conteneurs
  du projet** (demande « Down sur {nom} ? » : ses conteneurs et réseaux sont supprimés, les volumes et images restent).
- **Chaque conteneur** : une marque d'état (verte en cours d'exécution, une marque dédiée en pause ou en redémarrage,
  rouge après une sortie en erreur, grise à l'arrêt), le nom du service ou du conteneur (cliquer dessus pour les détails), son statut (« Up 2
  hours », « Exited (0) 3 days ago »), l'image, jusqu'à deux pastilles de port (un clic ouvre
  `http://localhost:<port>` dans le navigateur), le CPU et la mémoire (un tiret tant qu'ils ne sont pas lus), et des
  actions :
  - **Arrêter** / **Démarrer**, **Reprendre** pour un conteneur en pause, **Redémarrer** ;
  - **Terminal dans un pane Herdr** (un shell dans le conteneur ; grisé avec **Démarrer le conteneur pour ouvrir un
    terminal** quand il est arrêté) ;
  - **Logs et détails** ;
  - **Supprimer** (un conteneur en cours est d'abord arrêté ; son image et ses volumes nommés restent).
- États vides : **Lecture des conteneurs…**, **Aucun conteneur ne correspond.**, **Aucun conteneur sur cette
  machine.**

### Détails d'un conteneur

![Détails d'un conteneur, onglet Logs, avec les cartes Ressources, ports, Montages et Configuration](images/containers-details.png)

Cliquer sur le nom d'un conteneur ou sur son icône de logs.

- Un fil d'Ariane (**← Conteneurs / projet / service**), le nom, « image · identifiant court · statut · healthy », un
  bouton `localhost:<port>` quand il publie un port, et les mêmes boutons d'action.
- **Logs** : un champ **Filtrer les logs** (affiche « N lignes » pendant le filtrage), des bascules **Horodatage** et
  **Suivre** (avec Suivre activé, les nouvelles lignes arrivent chaque seconde et la vue défile), **Ouvrir dans un
  pane** et **Copier les logs**. Les 3 000 dernières lignes sont conservées. Les lignes contenant error, fatal ou
  panic sont en rouge, celles contenant warn ou warning en ambre. États vides : **Pas encore de logs.** et
  **Aucune ligne ne correspond.**
- **Inspecter** : la description complète du conteneur.
- **Variables** : ses variables d'environnement.
- **Processus** : ce qui tourne dedans (« Le conteneur ne tourne pas. » quand il est arrêté).
- Cartes latérales : **Ressources** (CPU, mémoire, réseau, processus), ports (« localhost:3000 ouvrir », cliquable),
  **Montages** (volume ou dossier lié, lecture-écriture ou lecture seule), **Configuration** (réseau, IP, politique de
  redémarrage, **Santé**).

### Images

- « 8 images · 3 inutilisées », un filtre, un champ « image:tag à télécharger » avec **Pull**, et **Supprimer les
  inutilisées**.
- Colonnes Image / Tag / Taille / Créée / Actions. Une pastille indique combien de conteneurs utilisent l'image, ou
  **libre**.
- Actions : **Lancer dans un pane (docker run --rm -it)**, **Mettre à jour (pull)**, **Couches dans un pane**,
  **Supprimer** (refusé tant que des conteneurs l'utilisent).

### Volumes

- « 5 volumes · 1 inutilisé », un champ « nom du volume » avec **Créer**, et **Supprimer les inutilisés**
  (irréversible, demande confirmation).
- Colonnes Volume / Taille / Utilisé par (noms de conteneurs, ou **Inutilisé** en ambre) / Actions :
  - **Parcourir dans un pane** : un shell avec le volume monté dans `/data`, en lecture seule ;
  - **Exporter en .tar.gz dans le dossier personnel** : écrit `~/docker-exports/<volume>-<date>.tar.gz` sur la machine
    du moteur et annonce « Exporté : {chemin} » ;
  - **Supprimer**.

### Réseaux

- « 4 réseaux », un champ « nom du réseau » avec **Créer**, et **Supprimer les inutilisés** (conserve bridge, host et
  none).
- Colonnes Réseau / Pilote / Sous-réseau / Conteneurs / Actions (supprimer, sauf pour les réseaux intégrés).

### Système

![L'onglet Système : moteur, utilisation du disque, builds, modèles et recherche Docker Hub](images/containers-system.png)

- Les versions du moteur (« Docker Desktop 4.37.1 · moteur 29.1.2 », ou « Docker Engine 29.1.2 ») et **Tout nettoyer** (supprime les conteneurs arrêtés, les images inutilisées, les réseaux et le
  cache de build ; les volumes restent).
- **Moteur** : les contextes Docker sous forme de pastilles (le contexte courant est mis en avant ; cliquer sur un
  autre pour y passer), le résumé du moteur (CPU, mémoire, nom), et l'utilisation du **Disque** par les images, les
  conteneurs, les volumes et le cache de build, chacun avec ce qui est récupérable et un bouton **Nettoyer**. Docker
  Desktop sur cet ordinateur : **Redémarrer** et **Arrêter** (qui demande confirmation). OrbStack sur cet ordinateur :
  **Redémarrer** (`orb restart docker`) et **Arrêter** (`orb stop`, avec confirmation). Ailleurs : **Redémarrer** ouvre
  un pane qui exécute `sudo systemctl restart docker`.
- **Builds** : les 6 derniers builds avec leur état et un bouton pour leurs logs dans un pane, ou « buildx history
  n'est pas disponible ici. »
- **Modèles** (Docker Model Runner) : les modèles avec leur taille et **Discuter** (ouvre un pane pour parler au
  modèle) ; « Aucun modèle. docker model pull ai/llama3.2 pour en ajouter un. » ; « Model Runner est arrêté. » avec
  **Activer**.
- **Docker Hub** : un champ **Rechercher sur Docker Hub** (**Entrée**), jusqu'à 6 résultats avec une pastille
  **Officielle** et des étoiles, et **Pull**.

### États du moteur

Quand le moteur ne tourne pas, la fenêtre montre ce qui ne va pas et quoi faire, avec **Vérifier à nouveau** dans tous
les cas.

| État | Affiche | Actions |
|------|---------|---------|
| Recherche | **Recherche du moteur de conteneurs…** | |
| Absent | **Docker n'est pas installé** : l'installation se fait dans un pane Herdr sur la machine ; le mot de passe sudo y est demandé, jamais stocké | **Installer Docker** (machines distantes) |
| Accès refusé | **Accès refusé au moteur** : Docker tourne mais l'utilisateur n'y a pas accès | **Rejoindre le groupe docker** (ouvre un pane ; se reconnecter ensuite), **Autoriser sudo docker sans mot de passe** (explique d'abord le risque, puis ouvre un pane qui installe la règle) |
| Arrêté | **Le moteur Docker est arrêté**, ou **OrbStack est arrêté** | **Démarrer OrbStack** (`orb start`) ou **Démarrer Docker Desktop** (macOS, cet ordinateur), **Démarrer Docker** (machines distantes, `sudo systemctl enable --now docker`) |
| Injoignable | **Machine injoignable** : pas de réponse de la machine | |

![La fenêtre quand le moteur est arrêté](images/containers-stopped.png)

Un devcontainer sans Docker utilise le Docker de la machine qui l'héberge (pastille « hôte du devcontainer »). Les
panes ne peuvent pas s'y ouvrir : « Indisponible : ce space est un devcontainer sans Docker, son terminal ne peut pas
joindre l'hôte. »

## Réglages

Aucun. La fenêtre suit la machine du space affiché, son moteur et le contexte Docker courant.

## Dépannage

- **Pas de bouton Conteneurs dans le rail** : la machine du space affiché n'a pas de commande `docker` dans son `PATH`.
  Installer OrbStack, Docker Desktop ou Docker Engine, puis changer de space ou attendre une minute.
- **Le bouton montre le mauvais moteur** (OrbStack et Docker Desktop installés tous les deux) : le contexte Docker
  courant décide. `docker context use orbstack` ou `docker context use desktop-linux`, puis attendre une minute.
- **« OrbStack est arrêté »** : **Démarrer OrbStack**, puis attendre (la fenêtre revérifie au bout de 8 secondes).
- **« Le moteur Docker est arrêté »** : sous macOS, **Démarrer Docker Desktop**, puis attendre (la fenêtre revérifie
  au bout de 8 secondes). Sous Windows et Linux sur cet ordinateur, démarrer Docker Desktop ou le service `docker` à la main,
  puis **Vérifier à nouveau**. Sur une machine distante, **Démarrer Docker**.
- **« Accès refusé au moteur »** : l'utilisateur ne peut pas utiliser le socket Docker. **Rejoindre le groupe docker**,
  puis se reconnecter à la machine. **Autoriser sudo docker sans mot de passe** fonctionne aussi, mais donne à cet
  utilisateur un accès root sans mot de passe sur cette machine ; Docker rootless est la seule option isolée.
- **« Machine injoignable »** : la machine distante n'a pas répondu (en veille, hors ligne ou en attente d'une connexion). La
  vérifier dans la liste des spaces du rail, puis **Vérifier à nouveau**.
- **« Docker n'est pas installé »** sur une machine distante : **Installer Docker** exécute le script d'installation de
  Docker dans un pane sur cette machine. Se reconnecter ensuite à la machine pour que le groupe `docker` s'applique.
- **Une action échoue** : le pied affiche « docker {commande} a échoué » (ou « orb {commande} a échoué ») et le message en rouge.

<!-- IMAGES:
containers-containers.png: Containers tab, engine running on this computer (chip "mac", "local"), two Compose projects "shop" (web, db, cache; db healthy, port chips 8080 and 5432) and "blog" (1 container) folded, plus a loose container "old-worker" exited with an error (red mark); CPU and memory filled; footer "Live · 5 containers · 3 running".
containers-details.png: details of "shop-web-1": Logs tab with Follow on, a red error line and an amber warning line, side cards Resources, Ports (localhost:8080 open), Mounts, Configuration with Health healthy.
containers-system.png: System tab: two contexts (desktop-linux highlighted), Docker Desktop engine summary, Disk rows with reclaimable sizes and Clean up, Builds with 3 entries (one failed), Models with one model and Chat, Docker Hub results for "postgres" with the Official chip.
containers-stopped.png: the window on a stopped Docker Desktop: pill "Stopped", the message "The Docker engine is stopped" with "Start Docker Desktop" and "Check again", left sections greyed out.
containers-update.png: the accent update bar under the header "Docker Desktop 4.37.1 is available." with Update, over the System tab; the rail is visible on the left with the app behind.
containers-orbstack.png: same layout with OrbStack: orbit icon in the rail and the header, "OrbStack 2.2.1" in the header, update bar "OrbStack 2.2.5 is available.", System tab ("OrbStack 2.2.1 · engine 29.1.2", Restart and Stop).
-->
