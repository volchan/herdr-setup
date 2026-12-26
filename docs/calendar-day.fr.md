# Calendrier du jour

[English](calendar-day.md)

Le mod Calendrier du jour affiche les réunions de la journée en haut de la fenêtre Herdr : ce qui est en cours ou à venir,
avec une petite frise de la journée. Il prévient avant chaque réunion par une petite fenêtre d'alerte, peut ouvrir un
résumé de la journée chaque matin et permet de rejoindre une visio en un clic. Les événements viennent du
Calendrier macOS, de n'importe quelle adresse iCal (Google Agenda, Outlook.com, iCloud…) ou d'Outlook classique sous
Windows, et ces sources peuvent se combiner.

![La barre du calendrier avec sa carte du jour ouverte](images/calendar-day-card.png)

## Où le trouver

- **La barre du calendrier** : un îlot en haut de la colonne de droite de la disposition islands, au-dessus des
  panneaux de saisie des temps et de pull requests. C'est le point d'entrée principal.
- **La carte du jour** : survoler la barre. Elle se déploie sous la barre avec toute la journée.
- **Détails d'un événement** : cliquer sur un événement dans la carte du jour, ou sur la barre quand elle affiche un
  événement.
- **Programme du jour** : un résumé de la journée, désactivé par défaut. Avec **Programme du jour** activé dans les
  Alertes des réglages, il s'ouvre la première fois que Herdr passe au premier plan chaque jour, à partir de 05:00.
  `herdr-app do calendar-day.morning` l'ouvre à tout moment.
- **Alertes** : de petites fenêtres dans le coin inférieur droit de la fenêtre Herdr, là où vont les notifications de
  Herdr.
- **Réglages du calendrier** : l'engrenage de la carte du jour ou du Programme du jour, ou un clic sur la barre
  tant qu'elle indique **Configurer le calendrier**. La fenêtre Volchan's Herd propose aussi **Choisir les agendas**
  tant qu'aucun agenda n'est configuré, et **Réglages** sur Calendrier du jour dans **Mods** à tout moment (même quand le bloc du calendrier
  est masqué).

## Prérequis

Rien à installer. Il faut au moins une source d'événements :

| Source | Systèmes | À configurer |
|--------|----------|--------------|
| Calendrier macOS | macOS | Autoriser Herdr à lire les calendriers quand macOS le demande (Réglages Système › Confidentialité et sécurité › Calendriers). Chaque compte ajouté à l'app Calendrier (iCloud, Google, Exchange…) en fait partie. |
| Adresse iCal | macOS, Linux, Windows | L'adresse iCal de l'agenda (voir [Obtenir une adresse iCal](#obtenir-une-adresse-ical)). |
| Outlook installé | Windows | Outlook classique (l'application de bureau). Le nouvel Outlook ne partage pas son agenda : utiliser plutôt son adresse iCal publiée. |

La première source vient d'elle-même sur un Mac (Calendrier de macOS : macOS demande l'accès la première fois que
Herdr le lit) et sur un PC avec Outlook classique (Outlook installé, rien à régler). Ailleurs (Linux, un PC sans
Outlook classique), il n'y en a pas encore. Installé depuis Volchan's Herd, le mod ouvre ses réglages une fois à la fin
de l'installation quand il n'a rien à montrer : sur **Sources** avec le champ d'adresse iCal prêt et la ligne « Google
Agenda, Outlook, iCloud : coller l'adresse iCal de l'agenda. Fermer sans rien ajouter garde le mod installé », ou,
quand macOS a refusé l'accès, avec **Ouvrir les réglages de confidentialité**. Pendant que macOS demande, le pied de
Volchan's Herd indique « macOS demande l'accès à Calendrier ». L'en-tête des réglages a alors un lien
**Volchan's Herd** qui ramène aux mods, comme chaque fois qu'ils s'ouvrent depuis là. Fermée sans réponse, la fenêtre ne revient pas : la barre indique
**Configurer le calendrier**.

Les sons d'alerte fonctionnent d'emblée sous macOS et Windows. Sous Linux, ils demandent `canberra-gtk-play` ou
`paplay` (PulseAudio / PipeWire) :

```sh
sudo apt install gnome-session-canberra   # canberra-gtk-play, Debian / Ubuntu
sudo apt install pulseaudio-utils         # ou paplay
```

## Fonctionnalités

### La barre du calendrier

- **Première ligne** : la réunion en cours avec le temps restant (par exemple « Revue de sprint  reste 18 min »), ou
  la prochaine réunion du jour avec le temps avant son début (« Démo client  dans 1 h 30 »). Les durées s'écrivent
  « 8 min », « 1 h », « 1 h 30 ». À moins de 10 minutes d'une réunion, la durée passe en ambre.
- Sans réunion en cours ni à venir : le titre de l'événement sur la journée (un congé, par exemple ;
  s'il y en a plusieurs, le premier et le nombre des autres, « Congé +1 »), sinon **Journée
  terminée** une fois les heures de travail finies, **Plus de réunion aujourd'hui** une fois les réunions du jour passées, ou **Rien de prévu** ; la première réunion du
  prochain jour ouvré est à droite (par exemple « jeu. 10:00 »).
- **Seconde ligne, la frise de la journée** : une fine piste sur les heures de travail, de 09:00 à 18:00 par défaut (plus large
  quand une réunion commence plus tôt ou finit plus tard), un bloc par réunion. Les réunions passées sont grises ; la réunion mise en avant
  est de la couleur d'accent quand elle est en cours, ambre quand elle commence dans les 10 minutes ; un trait
  vertical marque l'heure actuelle. Une journée avec un événement sur la journée remplit la piste en vert, sous les réunions.
- La bordure s'allume au survol. Un clic ouvre les détails de la réunion affichée.
- États :
  - **Lecture…** : premier chargement.
  - **Configurer le calendrier** : aucune source activée. Un clic ouvre les réglages.
  - **Calendrier indisponible** : toutes les sources ont échoué. Un clic ouvre les réglages, où chaque source dit
    pourquoi.
  - **Accès au calendrier refusé** : macOS a refusé l'accès au Calendrier (voir [Dépannage](#dépannage)). Dans le
    bloc du jour, il s'affiche dans la couleur d'accent (ce n'est pas une erreur) avec **Autoriser l'accès**, qui
    ouvre les réglages de confidentialité de macOS sur Calendriers.
- Les sources sont relues chaque minute tant que la fenêtre est visible, et aussitôt quand les réglages changent.

![États de la barre : en cours, bientôt, journée terminée, événement sur la journée seulement](images/calendar-day-bar-states.png)

### La carte du jour (survol de la barre)

- En-tête : **Aujourd'hui**, la date (« lun. 21 déc. »), le nombre de réunions déjà terminées (« 2 terminés ») et un
  engrenage (**Réglages du calendrier**).
- Une frise plus grande avec des repères d'heure (9 h, 13 h, 18 h avec les heures de travail par défaut).
- Les événements sur la journée sous forme de pastilles vertes, suivies de « toute la journée ».
- Une ligne par réunion : heure de début, titre, durée. Les réunions passées sont estompées et barrées ; la réunion en
  cours est mise en avant avec le temps restant (« reste 18 min »). Un clic ouvre ses détails.
- Sans réunion : **Rien de prévu**.

### Détails d'un événement

- En-tête : le titre (titre complet dans une infobulle quand il est coupé), une pastille **Échap** pour fermer.
- **Quand** : « 10:00 – 10:30  lun. 21 déc. », ou « lun. 21 déc. · toute la journée ».
- **Agenda**, **Lieu**, **Organisateur**.
- **Participants (N)** avec leur réponse : coche verte pour accepté, croix rouge pour refusé, point d'interrogation
  pour provisoire, tiret pour aucune réponse. Jusqu'à 12 noms, puis « + N autres ». Les participants et l'organisateur
  ne viennent que du Calendrier macOS (et d'Outlook pour l'organisateur) ; les adresses iCal ne les publient pas.
- **Notes** : les 600 premiers caractères de la description de l'événement.
- Pied : **Fermer**, et **Ouvrir la réunion** quand un lien de visio est trouvé (Google Meet, Zoom, Microsoft Teams,
  Webex, cherchés dans le lien, le lieu et les notes de l'événement ; sinon le premier lien web).
- **Échap** ou un clic à côté de la fenêtre la ferme.

![Détails d'un événement avec les participants et le bouton Ouvrir la réunion](images/calendar-day-details.png)

### Programme du jour (fenêtre du matin)

- Seulement avec **Programme du jour** activé dans les réglages (désactivé par défaut ; gardé activé pour un
  calendrier dont le programme s'affichait déjà avant ce réglage). Il s'ouvre alors une fois par jour, la première
  fois que la fenêtre Herdr est visible après 05:00, une fois le calendrier lu sans erreur. Si une autre fenêtre de
  réglages est ouverte, il attend sa fermeture. L'ajout du premier agenda l'affiche de nouveau pour la journée en
  cours.
- En-tête : **Programme du jour**, la date complète et un résumé (« 4 rendez-vous · 3 h 45 en réunion », ou « aucun
  rendez-vous »), un engrenage (réglages) et un bouton de fermeture.
- Les événements sur la journée sous forme de pastilles.
- Jusqu'à 8 réunions : heure et durée, titre, et une ligne indiquant **Visio**, « Salle 2, sans visio » ou
  **Sans visio**. La prochaine réunion (ou celle en cours) est mise en avant : « Prochain · dans 1 h 12 · visio » ou
  « En cours · reste 20 min ». Les lignes avec un lien de visio ont un bouton **Rejoindre** (le bouton principal sur
  la ligne mise en avant).
- Aucune réunion aujourd'hui : **Rien de prévu aujourd'hui**, puis « Prochain rendez-vous : lundi 22 décembre à 10:00,
  Point d'équipe ».
- Pied : **Ouvrir le calendrier** (l'app Calendrier sous macOS, Outlook sous Windows, ou le calendrier web de la
  première adresse Google, Outlook.com ou iCloud ; masqué quand il n'y en a pas) et **Fermer**. **Échap** ferme la fenêtre.

![Le Programme du jour avec quatre réunions](images/calendar-day-morning.png)

### Alertes de réunion

Une petite fenêtre dans le coin inférieur droit de la fenêtre Herdr. Une seule s'affiche à la fois : une nouvelle
alerte remplace la précédente.

| Alerte | Texte | Boutons | Durée |
|--------|-------|---------|-------|
| **10 min avant** | « Revue de sprint dans 10 min », puis l'heure, la fin et le lieu | fermer | 15 s, avec une barre qui rétrécit |
| **1 min avant** | « Revue de sprint dans 1 min » | **Rejoindre** quand il y a un lien de visio | 15 s, avec une barre qui rétrécit |
| **Au début** | « Revue de sprint commence », puis « 14:00 · 1 h 30 · visio » | **Rejoindre** et **Rappeler dans 5 min** quand il y a un lien de visio | jusqu'à fermeture |
| **Débordement** | « Revue de sprint déborde », puis « Fin prévue à 11:00. Démo client a commencé il y a 4 min. » | **Rejoindre le suivant**, **Ignorer** | jusqu'à fermeture |

- **Rappeler dans 5 min** affiche de nouveau l'alerte « commence » 5 minutes plus tard.
- Une alerte de débordement apparaît quand une nouvelle réunion commence alors que la réunion en cours n'est pas
  terminée.
- Chaque alerte joue un court son système, sauf si les sons sont désactivés dans les réglages de Herdr ou dans les
  réglages du calendrier.
- La couleur de l'alerte indique l'urgence : accent pour 10 min et le début, ambre pour 1 min, rouge pour un
  débordement.

![L'alerte de début (Rejoindre, Rappeler dans 5 min) et l'alerte de débordement (Rejoindre le suivant, Ignorer)](images/calendar-day-alert.png)

### Réglages du calendrier

La fenêtre **Calendrier** liste les sources, les heures de travail et les alertes. La ligne sous le titre donne un résumé (« 1 source · 3
agendas affichés »). Chaque changement est enregistré aussitôt et la ligne affiche « Appliqué, déjà actif »
quelques secondes. Chaque réglage est une ligne, avec sa commande à droite.

**Sources**

- Une carte par source, avec un interrupteur pour l'activer ou la désactiver, son nom et une ligne d'état : « 3
  agendas · 4 événements aujourd'hui », **Lecture…**, **désactivée**, ou ce qui a échoué (en rouge).
- Les sources iCal montrent leur adresse masquée (« calendar.google.com/… »), un crayon (**Modifier**) et une corbeille
  (**Retirer la source**). Les autres sources n'ont que la corbeille.
- Sous chaque source activée : un interrupteur par agenda qu'elle contient, pour afficher ou masquer cet agenda (par
  exemple masquer « Anniversaires »).
- Boutons d'ajout : **Calendrier macOS** (macOS, quand il n'est pas encore ajouté), **Google Agenda**, **Adresse
  iCal** et **Outlook installé** (Windows ; grisé avec une explication quand Outlook classique est absent).
- Accès macOS refusé : **Ouvrir les réglages de confidentialité** sous les sources.
- Une même réunion trouvée dans deux sources (même titre et même début) n'est affichée qu'une fois. Les événements
  annulés sont ignorés.

**Ajouter une adresse iCal**

1. Cliquer sur **Google Agenda** ou **Adresse iCal**. Un formulaire s'ouvre (**Nouvel agenda Google** / **Nouvelle
   adresse iCal**).
2. Saisir un **Nom** (par exemple « Perso ») et coller l'**Adresse** (`https://…` ou `webcal://…`).
3. Cliquer sur **Tester et ajouter** (ou appuyer sur **Entrée**). Le formulaire lit l'agenda : « Lecture de l'agenda… »,
   puis « Perso : 4 événements aujourd'hui » et la source est enregistrée. En cas d'échec, la raison s'affiche en
   rouge et rien n'est enregistré.

Pour changer une adresse, cliquer sur le crayon : le formulaire affiche **Modifier Perso** et « Actuelle :
calendar.google.com/… · vide pour la garder ». Cliquer sur **Tester et enregistrer**.

![Le formulaire de l'agenda Google avec son aide](images/calendar-day-settings-google.png)

**Heures de travail**

- **Début** et **Fin** (par défaut 09:00 et 18:00, minutes comprises ; « 08:30 », « 9h30 » et « 9 » sont lus aussi), sur une ligne.
  Elles sont enregistrées dès que les deux heures sont valides, ou avec **Entrée**. Il n'y a pas de bouton Appliquer.
- La frise couvre ces heures, et après la fin la barre indique **Journée terminée** au lieu de **Plus de réunion
  aujourd'hui**.
- Rien n'est enregistré quand une heure est illisible (« Heure illisible : l'écrire comme 09:00 ou 17:30 ») ou quand
  la fin ne vient pas après le début (« La fin doit venir après le début »).

**Alertes**

- **Alertes de réunion** : interrupteur général (« une fenêtre en bas à droite avant et au début de chaque
  rendez-vous »).
- **10 min avant**, **1 min avant**, **Au début**, **Débordement** (« quand la réunion en cours déborde sur la
  suivante »).
- **Son** : « un son court avec chaque alerte ». Affiche « coupé dans les réglages de Herdr » quand les sons de Herdr
  sont désactivés.
- **Programme du jour** : « s'ouvre chaque matin avec les rendez-vous du jour ». Désactivé par défaut.

**Échap** ou le × ferme la fenêtre. Il n'y a pas de bouton Fermer.

![Les réglages du calendrier avec une source macOS, une adresse Google désactivée et les interrupteurs d'alerte](images/calendar-day-settings.png)

## Obtenir une adresse iCal

Une adresse iCal est un lien privé vers un flux de calendrier. Une adresse secrète se traite comme un mot de passe :
toute personne qui la détient peut lire l'agenda. Le setup stocke les adresses hors du dossier du mod, dans
`~/.config/herdr-app/data/calendar-day.json` (lisible par son seul propriétaire sous macOS et Linux), et ne les
affiche que masquées, messages d'erreur compris.

### Google Agenda

1. Dans les réglages du calendrier, cliquer sur **Google Agenda**, puis sur **Ouvrir Google Agenda** (cela ouvre les
   paramètres de Google Agenda dans le navigateur).
2. À gauche, sous **Paramètres de mes agendas**, choisir l'agenda.
3. Sous **Intégrer l'agenda**, copier **Adresse secrète au format iCal**. Si l'agenda est public, **Adresse publique
   au format iCal** convient aussi.
4. La coller dans **Adresse** et cliquer sur **Tester et ajouter**.

L'adresse doit ressembler à `https://calendar.google.com/calendar/ical/…/basic.ics`. Si un compte professionnel n'a
pas d'adresse secrète, c'est que son administration l'a désactivée : demander de la réactiver, ou rendre l'agenda
public et utiliser l'adresse publique.

### Outlook.com ou Outlook sur le web (compte professionnel)

1. Ouvrir **Paramètres › Calendrier › Calendriers partagés**.
2. Sous **Publier un calendrier**, choisir le calendrier et le niveau de détail, puis cliquer sur **Publier**.
3. Copier le lien **ICS**.
4. Dans les réglages du calendrier, cliquer sur **Adresse iCal**, coller le lien et cliquer sur **Tester et
   ajouter**.

### iCloud

1. Dans l'app Calendrier (ou sur icloud.com), partager l'agenda et cocher **Calendrier public**.
2. Copier le lien `webcal://`.
3. Cliquer sur **Adresse iCal**, coller le lien et cliquer sur **Tester et ajouter**.

### Tout autre calendrier

Toute adresse `https://` ou `webcal://` d'un fichier `.ics` fonctionne de la même façon (jusqu'à 8 Mo). Les
événements récurrents, les exceptions et les fuseaux horaires sont gérés.

## Réglages

| Réglage | Où | Par défaut |
|---------|----|------------|
| Sources | Réglages du calendrier › Sources | macOS : Calendrier macOS activé. Linux et Windows : aucune |
| Agendas affichés | interrupteur sous chaque source | tous affichés |
| Heures de travail | Réglages du calendrier › Heures de travail | de 09:00 à 18:00 |
| Alertes de réunion | Réglages du calendrier › Alertes | activées |
| 10 min avant, 1 min avant, Au début, Débordement | Réglages du calendrier › Alertes | toutes activées |
| Son | Réglages du calendrier › Alertes | activé (désactivé quand les sons de Herdr le sont) |

Fichier de réglages : `~/.config/herdr-app/data/calendar-day.json`. Les sources sont relues chaque minute ; une
adresse iCal est téléchargée au plus toutes les 10 minutes.

## Dépannage

- **Configurer le calendrier** : aucune source n'est activée. Cliquer sur la barre et en ajouter une.
- **Accès au calendrier refusé** (macOS) : l'accès au Calendrier a été refusé à Herdr. **Autoriser l'accès** (bloc du
  jour) ou **Ouvrir les réglages de confidentialité** (réglages, sous les sources) ouvre Réglages Système ›
  Confidentialité et sécurité › Calendriers : donner l'accès complet à Herdr, puis attendre une minute ou rouvrir les
  réglages.
- **Calendrier indisponible** : toutes les sources ont échoué. Ouvrir les réglages : la ligne d'état de chaque source
  dit pourquoi.
- Messages lors du test d'une adresse :
  - **Coller l'adresse iCal de l'agenda** : le champ Adresse est vide.
  - **L'adresse doit commencer par https:// ou webcal://** : un lien de page web a été collé, pas le flux.
  - **Ce n'est pas une adresse iCal Google Agenda** : dans le formulaire Google, copier « Adresse secrète au format
    iCal » ou « Adresse publique au format iCal », pas le lien web de l'agenda ni le code d'intégration.
  - **Cet agenda n'est pas public** : l'adresse publique a été utilisée sur un agenda privé. Cocher « Rendre
    disponible publiquement » dans Google Agenda, ou utiliser l'adresse secrète.
  - **Adresse refusée par {hôte} (403)** ou **{hôte} répond 404** : le lien a été révoqué ou mal saisi. Le copier de
    nouveau.
  - **Ce n'est pas un agenda iCal** : l'adresse renvoie une page web, pas un calendrier.
  - **Agenda trop gros : plus de 8 Mo** : utiliser un agenda plus petit, ou une vue publiée avec moins d'historique.
  - **Pas de réponse** / **{hôte} injoignable** / **Lecture impossible** : problème réseau ou serveur en panne.
    Réessayer plus tard.
- **Outlook classique introuvable** (Windows) : seule l'application Outlook classique partage son agenda. Avec le
  nouvel Outlook, publier le calendrier et ajouter son lien ICS comme **Adresse iCal**.
- **Outlook ne répond pas** (Windows) : Outlook est occupé ou affiche une boîte de dialogue. L'amener au premier plan,
  fermer la boîte de dialogue et attendre une minute.
- **Pas de son d'alerte** : vérifier le réglage de son de Herdr et l'interrupteur **Son**. Sous Linux, installer
  `canberra-gtk-play` ou `paplay`.
- **Le Programme du jour ne s'est pas ouvert** : il ne s'ouvre qu'avec **Programme du jour** activé dans les réglages,
  une fois par jour, après 05:00, quand le calendrier a été lu sans erreur. Lancer `herdr-app do calendar-day.morning` pour le rouvrir.
- **Une réunion manque** : vérifier que l'interrupteur de son agenda est activé sous sa source. Les participants ne
  s'affichent que pour les événements du Calendrier macOS.

<!-- IMAGES:
calendar-day-card.png: the calendar bar at the top of the right column with the day card open under it, at about 14:42: "AI workshop" in progress (left 48 min) in the bar, timeline with past blocks grey and current in accent; card header "Today · Mon, Dec 21 · 2 done", a green "Day off" all-day chip, four rows (Team check-in 10:00 and Sprint review 11:30 struck through, AI workshop highlighted "48 min left", Client demo 17:00). Demo data: `herdr-app do calendar-day.demo`, first step.
calendar-day-bar-states.png: four crops of the bar stacked: in progress (AI workshop left 48 min), soon in amber ("Client demo in 8 min"), "Workday over" (demo at 21:29) with the next meeting on the right, all-day only (green timeline). Demo steps 1 to 4 of `calendar-day.demo`.
calendar-day-details.png: event details window for "Sprint review": When, Calendar "Work", Location, Organiser, Attendees (4) with accepted / declined / tentative marks, Notes with a Meet link, footer Close + Open the meeting. Fictive names only (Alex Martin, Sam Lee…).
calendar-day-morning.png: Today's schedule window (`herdr-app do calendar-day.morning-demo`): "Monday, December 21 · 4 meetings · 3 h 45 in meetings", two all-day chips, four rows, the Team check-in row highlighted "Next · in 1 h 12 · video call" with a primary Join button, footer Open the calendar / Close.
calendar-day-alert.png: two alerts side by side: "Client demo is starting" (45 min, video call; Join and Remind in 5 min) and the red overrun alert "Sprint review is running over" (Join the next one, Ignore).
calendar-day-settings.png: Calendar settings window: subtitle "2 sources · 2 calendars shown", a macOS Calendar card (3 calendars, Acme and Releases on, Holidays off) and a turned-off Google iCal card "Acme team" with masked address, pencil and bin; switches on the right; add buttons row; Work hours row (09:00 – 18:00 on the right, no Apply); Alerts section with the four alert kinds indented under Meeting alerts, Sound off at the bottom (the Today's schedule switch follows, below the fold); footer Esc to close only. 640 × 720, the body scrolls.
calendar-day-settings-google.png: same window with the "New Google calendar" form open: Open Google Calendar button and help text, Name "Personal", Address filled with a fake masked Google address, status line "Personal: 4 events today" in green, buttons Cancel / Test and add.
-->
