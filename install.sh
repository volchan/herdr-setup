#!/bin/sh
# Installs Herdr (if missing) and this setup, on macOS or Linux. Run from the cloned repository:
#   ./install.sh                 asks which optional mods to keep (in a terminal)
#   ./install.sh --all           every mod
#   ./install.sh --mods a,b      only these (./install.sh --list for the ids)
# Never waits for an answer when not in a terminal (an agent): it installs every mod unless --mods is given.
# Exit codes: 0 done; 2 a person must do something first, said on a last line starting with "ACTION:"; 1 failure.
set -eu
cd "$(dirname "$0")"
os=$(uname -s)
orig_path=$PATH
export PATH="$HOME/.local/bin:$PATH"

need() { command -v "$1" >/dev/null 2>&1; }
action() { echo "ACTION: $*"; exit 2; }
sudo_ok() { [ "$(id -u)" = 0 ] || sudo -n true 2>/dev/null || [ -t 0 ]; }
as_root() { if [ "$(id -u)" = 0 ]; then "$@"; else sudo "$@"; fi; }

case "${1:-}" in --list|--doctor|-h|--help)
  # Only looks: without Python there is nothing to run, so it says what to do instead of failing.
  need python3 && python3 -c 'import sys' >/dev/null 2>&1 || action "installer python3 (relancer ./install.sh sans option s'en charge), puis relancer"
  exec python3 setup/configure.py "$@" ;;
esac

# Python 3 and git: the setup's scripts need them.
if ! need python3 || ! python3 -c 'import sys' >/dev/null 2>&1 || ! need git; then
  if [ "$os" = Darwin ]; then
    xcode-select --install >/dev/null 2>&1 || true
    action "accepter l'installation des Command Line Tools d'Apple (fenêtre ouverte), puis relancer ./install.sh"
  fi
  pkgs="python3 git curl fontconfig"
  if need apt-get; then cmd="apt-get update && apt-get install -y $pkgs"
  elif need dnf; then cmd="dnf install -y $pkgs"
  elif need pacman; then pkgs="python git curl fontconfig"; cmd="pacman -Sy --noconfirm $pkgs"
  elif need zypper; then cmd="zypper install -y $pkgs"
  else action "installer python3 et git avec le gestionnaire de paquets, puis relancer ./install.sh"
  fi
  sudo_ok || action "lancer : sudo sh -c '$cmd' (mot de passe requis), puis relancer ./install.sh"
  as_root sh -c "$cmd"
fi

if ! need herdr-app; then
  echo "Installation de Herdr…"
  need curl || action "installer curl, puis relancer ./install.sh"
  # Downloaded whole first: a cut connection must not run half a script.
  if t=$(mktemp) && curl -fsSL https://releases.herdr.dev/app/install.sh -o "$t" && sh "$t"; then r=0; else r=1; fi
  rm -f "$t"
  [ $r = 0 ] || { echo "L'installation de Herdr a échoué" >&2; exit 1; }
fi

python3 setup/configure.py "$@"

case ":$orig_path:" in
  *":$HOME/.local/bin:"*) ;;
  *) echo "Ajoute ~/.local/bin à ton PATH (herdr-app, hc) : export PATH=\"\$HOME/.local/bin:\$PATH\"" ;;
esac
herdr-app do layout.switch '{"name":"islands"}' >/dev/null 2>&1 || echo "Ouvre Herdr, puis choisis le layout « islands » (ctrl-shift-l)."
echo "Terminé."
