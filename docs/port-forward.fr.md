# Ports redirigés

[English](port-forward.md)

Ports redirigés rend les serveurs web et autres ports ouverts sur les machines distantes accessibles sur cet
ordinateur, à `localhost`, sans aucune commande. Il repère les ports que les programmes de l'utilisateur ouvrent sur chaque machine
connectée à Herdr, redirige chacun par ssh et les liste : un clic ouvre le port dans le navigateur.

![La carte Ports avec deux machines, sous la carte DevPod](images/port-forward-card.png)

## Où le trouver

- **La carte Ports** : un îlot dans la colonne de gauche de la disposition islands, sous la carte DevPod. Elle
  grandit et rétrécit avec son contenu. La déplacer en la faisant glisser par son en-tête.
- Il n'y a ni fenêtre, ni réglage, ni notification : tout se passe dans la carte.

## Prérequis

- **ssh** sur cet ordinateur, dans `/usr/bin/ssh`, avec les connexions de contrôle (OpenSSH sous macOS et Linux ; sous
  Windows, le ssh de Git for Windows, pas l'OpenSSH de Windows).
- Des machines distantes ajoutées à Herdr (un workspace DevPod, un serveur…) et joignables avec une clé, sans demande
  de mot de passe : la redirection tourne en arrière-plan et ne peut pas en réclamer un. Tester avec :

  ```sh
  ssh -o BatchMode=yes <target> true
  ```

- Pour lister les ports, sur une machine Linux : `ss` (paquet `iproute2`, présent sur la plupart des systèmes), sinon
  `netstat -p` (paquet `net-tools`, ou un BusyBox compilé avec). Sur une machine macOS : `lsof` (fourni). Sur une
  machine Windows : PowerShell.

## Fonctionnalités

### Redirection automatique

- Toutes les 5 secondes, la carte regarde les machines de Herdr et garde celles qui sont connectées (les machines
  temporaires sont écartées).
- Toutes les 15 secondes (aussitôt pour une nouvelle machine), elle liste les ports en écoute sur chaque machine et
  garde :
  - les ports TCP à partir de 1024,
  - ouverts par des programmes lancés depuis un terminal Herdr sur cette machine (ses services et applications,
    Docker Desktop, éditeurs, AirPlay, démons système, restent à l'écart),
  - en écoute sur toutes les adresses ou sur `127.0.0.1` (les serveurs uniquement IPv6 fonctionnent aussi).
- Les ports ouverts par Claude Code et les autres agents de code que Herdr connaît sont ignorés, pour que leurs
  serveurs internes n'apparaissent pas. Ceux de ssh (tunnels, redirections de cette carte sur une machine qui fait
  tourner Herdr) et du proxy ssh de DevPod aussi.
- Un serveur lancé autrement (une base de données démarrée par `docker compose`, un service système) n'est pas
  redirigé : le lancer depuis un terminal Herdr, ou le rediriger à la main avec `ssh -L`.
- Chaque port gardé est redirigé vers le même port sur cet ordinateur : `localhost:5173` atteint le port 5173 de la
  machine. Un port qui se ferme sur la machine est libéré ici.
- Une seule connexion ssh par machine transporte tous ses ports. Elle est vérifiée chaque minute (et après une redirection en
  échec) et relancée quand elle est tombée. Elle est fermée quand la machine quitte Herdr.

### La carte

- En-tête : **Ports** et un compteur, « 3 redirigés » (toutes machines confondues).
- Une ligne par machine : son nom, puis une pastille par port (`:3000`, `:5173`). Les noms longs sont coupés ;
  le survol affiche le nom complet.
- Le survol d'une pastille affiche `http://localhost:5173` ; un clic ouvre la page dans le navigateur.
- Les machines sans port redirigé ne sont pas listées, sauf si leur connexion est coupée.
- **Tunnel coupé** : le nom de la machine devient rouge avec la marque d'échec (un rond plein barré d'une croix), et son infobulle indique « {nom} · tunnel coupé ».
  La carte continue d'essayer.
- **Ports impossibles à lister** : le nom de la machine devient rouge avec la marque d'échec (un rond plein barré d'une croix), et son infobulle indique
  « {nom} · impossible de lister les ports (ss, netstat ou lsof absent) ». Les ports déjà redirigés restent.
- **Port déjà pris** : une pastille rouge avec la marque d'échec (`:3000`) quand ce port est déjà utilisé sur cet
  ordinateur, souvent par le même port redirigé depuis une autre machine ; son infobulle la nomme (« Port 3000 déjà redirigé
  ici depuis build-box : celui-ci suivra dès qu'il sera libre »). La carte réessaie à chaque relevé.
- États vides : **Aucune machine distante** (aucune machine connectée), **Aucun port ouvert** (des machines sont
  connectées, aucune n'a de port à rediriger).

![Une machine dont le tunnel est coupé (son nom en rouge avec la marque d'échec), la carte vide avec « Aucun port ouvert », et une pastille rouge :3000 sur staging pour un port que build-box redirige déjà](images/port-forward-states.png)

### Ouvrir des pages depuis une machine distante

- Une page de relecture de l'outil Plannotator s'ouvre toute seule dans le navigateur quand elle apparaît. Elle est
  reconnue à son programme, quel que soit son port (chaque relecture en prend un libre). Quand ce port est déjà utilisé
  sur cet ordinateur, la page s'ouvre sur le suivant qui est libre (jusqu'à 8 plus loin, puis un port libre entre 20000 et 29999 : Windows
  réserve des plages entières de ports hauts pour Hyper-V et WSL) et sa pastille montre les deux,
  `:52114 → :52115`.
- Un programme qui a quitté son terminal (le serveur de Plannotator, un agent en arrière-plan) est quand même trouvé sous
  Linux et macOS, grâce au terminal d'où il vient. Sur une machine Windows, seuls les programmes encore sous le core de
  Herdr sont trouvés.
- Une machine distante peut demander à cet ordinateur d'ouvrir une page claude.ai ou console.anthropic.com : écrire
  l'adresse seule sur sa ligne dans `~/.local/state/herdr/open-urls` sur cette machine. La carte lit le fichier toutes les 5
  secondes, ouvre chaque adresse une fois, puis le vide. Le setup s'en sert pour que les liens que Claude Code affiche
  sur une machine distante s'ouvrent dans le navigateur de cet ordinateur. Les autres adresses sont ignorées.

## Réglages

Aucun.

## Dépannage

- **Aucune machine distante** : aucune machine n'est connectée dans Herdr. Ouvrir un espace sur une machine distante (ou
  démarrer son workspace DevPod).
- **Aucun port ouvert** : rien n'écoute sur la machine, ou seulement sur des ports sous 1024, sur une autre adresse que
  `127.0.0.1`, ou pour un autre utilisateur. Un serveur de développement lié à une adresse du réseau de la machine (par
  exemple `10.0.0.5`) est aussi ignoré : le démarrer sur `0.0.0.0` ou `127.0.0.1`.
- **Une machine en rouge, tunnel coupé** : la connexion ssh a échoué. Lancer `ssh -o BatchMode=yes <target> true` dans
  un terminal de cet ordinateur ; la commande doit réussir sans rien demander. Un workspace DevPod arrêté est injoignable : le
  démarrer.
- **Une pastille de port rouge** : ce port est déjà utilisé sur cet ordinateur, par un autre programme ou par le
  même port redirigé depuis une autre machine (son info-bulle la nomme). La carte réessaie à chaque relevé et le
  redirige dès qu'il se libère ; sinon arrêter le programme local, ou démarrer le serveur distant sur un autre port.
- **Une machine en rouge, ports impossibles à lister** : installer `ss` (`iproute2`) ou `netstat` (`net-tools`) sur
  cette machine Linux ; le `netstat` d'un BusyBox sans `-p` ne peut pas dire quel utilisateur a ouvert un port.
- **Windows** : si rien n'est jamais redirigé, vérifier que `/usr/bin/ssh` existe dans Git Bash (`ls /usr/bin/ssh`).

<!-- IMAGES:
port-forward-card.png: the Ports card in the left column, header "Ports" + "4 forwarded", two fictive machines: "build-box" with :3000 :5173 :8080, "staging" with :4000. DevPod card visible above.
port-forward-states.png: three crops: the card with "staging" in red with the failed mark (no tooltips); the empty card "0 forwarded" with "No open port"; and "4 forwarded" with build-box :3000 :5173 :8080 and staging :4000 plus a red :3000 chip (the port build-box already forwards).
-->
