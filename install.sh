#!/bin/sh
# Installs Herdr (if missing) and this setup, on macOS or Linux. Run from the cloned repository:
#   ./install.sh                 asks which optional mods to keep
#   ./install.sh --all           every mod
#   ./install.sh --mods a,b      only these (./install.sh --list for the ids)
set -eu
cd "$(dirname "$0")"
os=$(uname -s)
orig_path=$PATH
export PATH="$HOME/.local/bin:$PATH"

need() { command -v "$1" >/dev/null 2>&1; }

# Python 3 and git: the setup's scripts need them.
if ! need python3 || ! python3 -c 'import sys' >/dev/null 2>&1 || ! need git; then
  if [ "$os" = Darwin ]; then
    echo "Installe les Command Line Tools d'Apple (python3, git), puis relance ./install.sh"
    xcode-select --install || true
    exit 1
  elif need apt-get; then sudo apt-get update && sudo apt-get install -y python3 git curl fontconfig
  elif need dnf; then sudo dnf install -y python3 git curl fontconfig
  elif need pacman; then sudo pacman -Sy --noconfirm python git curl fontconfig
  elif need zypper; then sudo zypper install -y python3 git curl fontconfig
  else echo "Installe python3 et git, puis relance ./install.sh"; exit 1
  fi
fi

if ! need herdr-app; then
  echo "Installation de Herdr…"
  curl -fsSL https://releases.herdr.dev/app/install.sh | sh
fi

python3 setup/configure.py "$@"

case ":$orig_path:" in
  *":$HOME/.local/bin:"*) ;;
  *) echo "Ajoute ~/.local/bin à ton PATH (herdr-app, hc) : export PATH=\"\$HOME/.local/bin:\$PATH\"" ;;
esac
herdr-app do layout.switch '{"name":"islands"}' >/dev/null 2>&1 || echo "Ouvre Herdr, puis choisis le layout « islands » (ctrl-shift-l)."
echo "Terminé."
