# Politique de sécurité

[English](SECURITY.md)

## Version prise en charge

Seule la **dernière version** (le tag `vYYYY.M.D.N` le plus récent) reçoit des corrections. Les installations
vérifient seules les mises à jour toutes les 10 minutes : une correction leur arrive sous forme de nouvelle version ;
les anciennes versions ne sont pas corrigées.

## Signaler une vulnérabilité

La signaler en privé, jamais dans une issue, une discussion ou une pull request publique :

1. ouvrir l'onglet **Security** du dépôt, puis **Report a vulnerability**
   ([lien direct](../../security/advisories/new)) : seul le mainteneur voit le signalement ;
2. préciser ce qui est touché (installeur, vérification des mises à jour, un mod, un script, la garde du core
   Windows…), la version du setup (`VERSION` dans le clone ou `"version"` dans `~/.config/herdr-app/setup.json`), le
   système, les étapes pour reproduire et l'impact ;
3. laisser de côté les vrais secrets (jetons, adresses d'agenda, noms de machines) : les décrire à la place.

Les signalements en français ou en anglais sont les bienvenus. C'est un projet personnel, maintenu au mieux : le
signalement reçoit une réponse, puis une correction dans une version ; l'avis est publié une fois les installations
corrigées, avec le nom de la personne qui l'a signalé, sauf avis contraire de sa part.

**Hors périmètre** : Herdr lui-même (à signaler au projet Herdr) et les mods externes (à signaler à leur origine,
listée dans [THIRD_PARTY.md](THIRD_PARTY.md) ; ici aussi quand les modifications du setup sont en cause).

## Comment les versions sont protégées

- Chaque version est un commit tagué `vYYYY.M.D.N` ; le tag est signé avec la clé SSH du setup.
- À l'installation, le signataire autorisé (`setup/allowed_signers`) est gardé dans le dossier Herdr. Une mise à jour
  est refusée quand le tag le plus récent n'est pas signé par cette clé, ne pointe pas sur la branche publiée ou n'est
  pas plus récent que la version installée (pas de retour en arrière ni de rejeu).
- Un commit qui arrive dans le dépôt sans version signée (une pull request fusionnée, un compte compromis sans la clé)
  n'est donc jamais installé comme mise à jour. Les pull requests sont importées par le mainteneur et publiées dans une
  version signée (voir [CONTRIBUTING.fr.md](CONTRIBUTING.fr.md)).
- Les mods externes sont téléchargés au commit exact noté dans `home/upstream.json`, puis modifiés ; un commit plus
  récent de leur origine n'est jamais pris en silence.
