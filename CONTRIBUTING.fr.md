# Contribuer à Volchan's Herd

[English](CONTRIBUTING.md)

Signalements de bugs, idées, corrections de la documentation et pull requests sont les bienvenus, **en français ou en
anglais**.

- **Questions et idées à discuter** : [Discussions](../../discussions).
- **Bugs et demandes de fonctionnalité ou de mod** : [Issues](../../issues/new/choose), avec les formulaires prévus.
- **Problèmes de sécurité** : jamais dans une issue publique ; voir [SECURITY.fr.md](SECURITY.fr.md).
- Chaque participation suit le [code de conduite](CODE_OF_CONDUCT.md).

## Comment une pull request est intégrée

Les installations n'acceptent que des **versions signées** : chaque version est un commit tagué `vYYYY.M.D.N`, et le
tag est signé avec la clé du setup. Un commit fusionné sur GitHub n'a pas de tag signé : toutes les installations
refuseraient la vérification de mise à jour suivante. C'est pourquoi **les pull requests ne sont jamais fusionnées sur
GitHub**. À la place :

1. Le mainteneur relit la pull request ici, comme d'habitude.
2. Une fois prête, la modification est importée dans la source du setup, son auteur crédité comme co-auteur.
3. La version suivante la publie, et ses notes de version citent l'auteur.
4. La pull request est fermée avec un commentaire qui nomme cette version.

Rien ne se perd : la modification arrive telle qu'écrite (ou avec les corrections convenues pendant la relecture).

## Où modifier quoi

| Pour modifier | Fichiers |
|---------------|----------|
| Un mod fait pour ce setup (calendar-day, containers, devpod-controls, gh-project, mod-updates, port-forward, pull-requests, stats-panel, timesheet, volchan-herd, islands-changes, islands-menu, islands-toast…) | `home/mods/<mod>/` |
| Raccourcis, réglages, thème, scripts | `home/keys*.json`, `home/settings.json`, `home/themes/`, `home/bin/` |
| L'installeur et les mises à jour | `setup/configure.py`, `setup/i18n/`, `setup/mods.json`, `install.sh`, `install.ps1` |
| La documentation | `README.md` / `README.fr.md`, `docs/<mod>.md` / `docs/<mod>.fr.md`, `INSTALL.md` |
| Le plugin Claude Code de session-bar | `claude-plugins/session-bar/` |

Pas à la main :

- **Les mods externes** (filetree, file-icons, session-bar, git-graph, auto-title, revive, les mods islands-agents,
  islands-pane, islands-spaces, islands-tabs et islands-workspace-chrome, et le layout islands) ne sont pas stockés
  ici : ils sont téléchargés depuis leur origine (`home/upstream.json`) puis modifiés par `setup/patches/`. Corriger un
  problème dans le projet d'origine, ou ouvrir une issue ici quand il vient des modifications du setup.
- `VERSION`, `CHANGELOG*.md`, `setup/source` et `setup/patches/` sont écrits à chaque version.
- `setup/allowed_signers` contient la clé des versions : jamais modifié par une pull request.
- Les fichiers `i18n.js`, `dialog.js`, `drag.js`, `ssh.js` ou `setup.js` d'un mod sont des copies d'un même utilitaire
  partagé. Les modifier dans une pull request ne pose pas de problème : le mainteneur reporte la modification dans
  l'original et dans chaque copie.

## Règles pour une modification

- **Design** : tout ce qu'un mod affiche suit [`home/DESIGN.md`](home/DESIGN.md) (jetons du thème, icônes Lucide, pas
  d'emoji, états, formulations).
- **Les deux langues** : chaque texte affiché par un mod est dans ses `i18n/en.json` et `i18n/fr.json` (mêmes clés) ;
  les messages de l'installeur dans `setup/i18n/`. Le français reste neutre (jamais de « tu »), l'anglais évite
  « you » / « your » dans l'interface. « Volchan's Herd » ne se traduit pas.
- **La documentation dans la même modification** : ce qui change une fonctionnalité, un libellé, un réglage ou une
  étape d'installation met à jour la documentation en français et en anglais. Les captures d'écran n'utilisent que
  des données fictives ; indiquer dans la pull request celles qui ne correspondent plus, le mainteneur les refait.
- **Vérifier** :
  - `herdr-app check ~/.config/herdr-app/mods/<mod>` passe pour chaque mod modifié (tester la modification dans la copie
    installée, que Herdr recharge en direct, puis la reporter dans `home/mods/<mod>/`) ;
  - `python3 setup/configure.py --demo` passe après une modification de l'installeur (Windows : `python`) ;
  - les scripts qui ont un autocontrôle `--demo` le passent toujours ;
  - essayer dans Herdr, sur chaque système concerné (macOS, Linux, Windows) quand c'est possible.
- **Pas de données personnelles** : ni vrais noms, ni adresses e-mail, chemins personnels, noms de machines, jetons ou
  adresses d'agenda, dans le code, la documentation, les captures ou les messages de commit.
- **Commits** : [Conventional Commits](https://www.conventionalcommits.org) en anglais, sans gitmoji
  (`fix(calendar-day): keep the last events when offline`).

## Pour le mainteneur

- `herdr-setup-import-pr <numéro>` (dans le `bin/` de la source) montre où va chaque fichier de la pull request et s'il
  s'applique ; rien ne change. Il refuse les chemins dangereux, les fichiers générés et les mods externes, et liste ce
  qui reste à faire à la main : les fichiers binaires (les captures sont refaites) et les copies d'utilitaires
  (modifiées dans le `lib/` de la source).
- `herdr-setup-import-pr <numéro> --apply` : `home/<chemin>` est commité dans la source en `<chemin>`, chaque
  contributeur en `Co-authored-by: Nom <login@users.noreply.github.com>` et le sujet `<titre> (#<numéro>, thanks
  @<login>)` ; les fichiers de la racine vont dans le clone de publication, non commités.
- `herdr-setup-export --push` publie la version signée suivante, dont les notes reprennent ce sujet.
- `herdr-setup-import-pr --close <numéro> v<version>` ferme la pull request avec un commentaire qui nomme la version.
