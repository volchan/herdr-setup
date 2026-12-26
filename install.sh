#!/bin/sh
# Installs Herdr (if missing) and this setup, on macOS or Linux. Run from the cloned repository:
#   ./install.sh                 the base of the setup, no optional mod (Herdr offers them; setup/configure.py --add a,b)
#   ./install.sh --all           also every optional mod
#   ./install.sh --mods a,b      also these (./install.sh --list for the ids)
#   ./install.sh --like <file>   the mods and language of another machine's setup.json
#   --lang fr|en                 the language (messages, mods); without it a first install in a terminal asks it,
#                                with the system's preselected; otherwise the installed one, else the system's.
# Asks nothing else, and nothing when not run from a terminal.
# Exit codes: 0 done; 2 a person must do something first, said on a last line starting with "ACTION:" when stdout is
# not a terminal (agents, scripts), as a sentence and the command to run again in a terminal; 1 failure.
set -eu
cd "$(dirname "$0")"
os=$(uname -s)
orig_path=$PATH
again="./install.sh${*:+ $*}"
export PATH="$HOME/.local/bin:$PATH"

need() { command -v "$1" >/dev/null 2>&1; }
# A Python 3 the setup can run: 3.9 or later.
py_ok() { need python3 && python3 -c 'import sys; sys.exit(sys.version_info < (3, 9))' >/dev/null 2>&1; }
# A step only a person can do: sh.stop.<what> in a terminal, sh.action.<what> on an ACTION: line otherwise.
action() {
  if [ -t 1 ]; then echo; msg "sh.stop.$1" "${2:-}"; msg sh.runAgain "$again"; else echo "ACTION: $(msg "sh.action.$1" "${2:-}")"; fi
  exit 2
}
# A message of setup/i18n/<lang>.json (one line each, read without jq), its {placeholder} filled in with $2.
msg() {
  m=$(sed -n "s/^  \"$1\": \"\(.*\)\",\{0,1\}\$/\1/p" "setup/i18n/$lang.json" | sed 's/\\"/"/g; s/\\\\/\\/g')
  [ $# -ge 2 ] && case "$m" in *"{"*"}"*) m="${m%%\{*}$2${m#*\}}" ;; esac
  printf '%s\n' "$m"
}
sudo_ok() { [ "$(id -u)" = 0 ] || sudo -n true 2>/dev/null || [ -t 0 ]; }
as_root() { if [ "$(id -u)" = 0 ]; then "$@"; else sudo "$@"; fi; }

# Language: --lang, else the installed one, else the system's (asked on a first install from a terminal).
lang=
like=
prev=
for a in "$@"; do [ "$prev" = --lang ] && lang=$a; [ "$prev" = --like ] && like=$a; prev=$a; done
setup_json="${HERDR_APP_HOME:-$HOME/.config/herdr-app}/setup.json"
installed=
[ -f "$setup_json" ] && installed=$(sed -n 's/.*"lang": *"\([a-z]*\)".*/\1/p' "$setup_json" | head -n 1)
[ -z "$installed" ] && [ -f "$like" ] && installed=$(sed -n 's/.*"lang": *"\([a-z]*\)".*/\1/p' "$like" | head -n 1)
if [ "$os" = Darwin ]; then sys=$(defaults read -g AppleLanguages 2>/dev/null | sed -n 's/^[ (]*"\{0,1\}\([a-z][a-z]\).*/\1/p' | head -n 1)
else sys=${LC_ALL:-${LC_MESSAGES:-${LANG:-}}}; fi
case "$sys" in fr*) sys=fr ;; *) sys=en ;; esac
ask=
case "$lang" in fr|en) ;; *) lang=${installed:-}; case "$lang" in fr|en) ;; *) lang=$sys; ask=1 ;; esac ;; esac
case "${1:-}" in --list|--doctor|-h|--help) ask= ;; esac
if [ -n "$ask" ] && [ -t 0 ] && [ -t 1 ]; then
  # Arrows (or 1 / 2) move the choice, Enter takes it; the system's language starts selected.
  sel=$lang sysl=$lang esc=$(printf '\033')
  old=$(stty -g); stty -icanon -echo min 1 time 0
  trap 'stty "$old"; exit 130' INT
  printf '%s\n' "$(msg lang.title)"
  while :; do
    for c in fr en; do
      name=Français; [ "$c" = en ] && name=English
      note=; [ "$c" = "$sysl" ] && note=$(msg lang.system)
      if [ "$c" = "$sel" ]; then printf '\033[2K\033[36m  > %-10s%s\033[0m\n' "$name" "$note"; else printf '\033[2K    %-10s%s\n' "$name" "$note"; fi
    done
    printf '\033[2K%s\n' "$(msg lang.enterKeeps)"
    key=$(dd bs=1 count=1 2>/dev/null)
    [ "$key" = "$esc" ] && key=$key$(dd bs=2 count=1 2>/dev/null)
    [ -z "$key" ] && break
    if [ "$key" = "$esc[A" ] || [ "$key" = 1 ]; then sel=fr; fi
    if [ "$key" = "$esc[B" ] || [ "$key" = 2 ]; then sel=en; fi
    printf '\033[3A'
  done
  stty "$old"; trap - INT
  lang=$sel
  echo
elif [ -n "$ask" ]; then
  msg lang.auto
fi
set -- "$@" --lang "$lang"

case "${1:-}" in --list|--doctor|-h|--help)
  # Only looks: without Python there is nothing to run, so it says what to do instead of failing.
  need python3 && python3 -c 'import sys' >/dev/null 2>&1 || action python
  py_ok || action pythonOld
  exec python3 setup/configure.py "$@" ;;
esac

# Python 3 and git: the setup's scripts need them.
if ! need python3 || ! python3 -c 'import sys' >/dev/null 2>&1 || ! need git; then
  if [ "$os" = Darwin ]; then
    xcode-select --install >/dev/null 2>&1 || true
    action clt
  fi
  pkgs="python3 git curl fontconfig"
  if need apt-get; then cmd="apt-get update && apt-get install -y $pkgs"
  elif need dnf; then cmd="dnf install -y $pkgs"
  elif need pacman; then pkgs="python git curl fontconfig"; cmd="pacman -Sy --noconfirm $pkgs"
  elif need zypper; then cmd="zypper install -y $pkgs"
  else action pkgs
  fi
  sudo_ok || action sudo "$cmd"
  as_root sh -c "$cmd"
fi
py_ok || action pythonOld

if ! need herdr-app; then
  msg sh.installingHerdr
  need curl || action curl
  # Downloaded whole first: a cut connection must not run half a script.
  if t=$(mktemp) && curl -fsSL https://releases.herdr.dev/app/install.sh -o "$t" && sh "$t"; then r=0; else r=1; fi
  rm -f "$t"
  [ $r = 0 ] || { msg sh.herdrFailed >&2; exit 1; }
fi

python3 setup/configure.py "$@"

# Only when herdr-app or hc is reachable through ~/.local/bin alone.
for c in herdr-app hc; do
  if [ -x "$HOME/.local/bin/$c" ] && ! (PATH=$orig_path; command -v "$c" >/dev/null 2>&1); then msg sh.addPath; break; fi
done
keys=other; [ "$os" = Darwin ] && keys=mac
herdr-app do layout.switch '{"name":"islands"}' >/dev/null 2>&1 || msg "sh.openLayout.$keys"
echo
msg sh.done "$(cat VERSION 2>/dev/null)"
msg sh.next
msg sh.back
