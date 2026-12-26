#!/usr/bin/env python3
"""Copies this Herdr setup into the Herdr home.

configure.py                 installs the base (no optional mod; Herdr offers them, --add installs them);
                             run again, it reinstalls the same mods
configure.py --all           also every optional mod this system can run and has what it needs for (but the ones
                             kept for a few people, "all": false in mods.json: timesheet)
configure.py --mods a,b      only these optional mods (ids from --list)
configure.py --like <setup.json>
                             the optional mods of another machine's setup.json (those this system runs) and its language;
                             the agents stay this machine's own
configure.py --list          lists the optional mods
configure.py --check         fetches the repository, prints {"current", "latest", "notes", "offer", "available"} as JSON
configure.py --update [--add a,b] [--never c]
                             pulls the repository and reinstalls the same mods, plus --add; new mods not in
                             --add or --never stay offered until Volchan's Herd shows them (--later)
configure.py --add a,b       installs these mods of the current version afterwards
configure.py --remove a,b    takes these installed mods out (folders, files, blocks); their settings stay (data/, and
                             mods/<id>/config.json kept in data/removed-mods until the mod comes back)
configure.py --never a,b     stops offering these mods (--add still installs them)
configure.py --later a,b     records these mods as seen (no longer offered), no reinstall
configure.py --doctor        prints as JSON what is installed and what each mod still needs (for agents)
configure.py --uninstall [--restart]
                             back to the config from before the setup (<home>.backup-before-volchan-herd); the current
                             one is kept in <home>.removed-<date>, the setup's Claude Code additions are taken out
                             (and on Windows the core guard's tasks)
configure.py --agents a,b [--main a] [--claude-accounts dir1,dir2]
                             the coding agents the setup works with (ids of setup/agents.json), the main one first by
                             default; records them in setup.json and applies what the setup adds for each, no reinstall
                             (with --add: recorded once these mods are installed). Claude Code's additions go into each of
                             its accounts (config folders: ~/.claude, ~/.claude-*, those a shell profile or programs.json
                             sets CLAUDE_CONFIG_DIR to); --claude-accounts keeps them to these (the others are recorded
                             in setup.json "claude_accounts_off" and cleaned; an account found later gets them)
configure.py --claude-on dir1,dir2
                             puts the setup's Claude Code additions into these accounts (a folder rule of
                             Volchan's Herd › Claude accounts uses them) and takes them out of "claude_accounts_off"
Also: --home <dir> (default: $HERDR_APP_HOME or ~/.config/herdr-app), --no-font, --lang fr|en (messages and mods;
kept in setup.json; default: the language kept there, else the system's), --no-backup (an install that already has
setup.json makes no new dated copy: the 2nd and later mods of a batch installed from Herdr).

The current home is copied aside first: before the first install to <home>.backup-before-volchan-herd (kept for good),
then to <home>.backup-<date> (the last 5 kept). Files of yours the setup does not ship (mods/*/config.json, data/,
state) stay. AGENTS.local.md (the notes every agent reads) is installed only where there is none; CLAUDE.md too,
unless it is a copy of one the setup shipped (it used to be replaced on every update). A first install replaces
settings.json and keys.json (the first backup keeps them). A file the new version no longer ships is taken away when it
is still as shipped (setup.json "files" records what was), kept and listed when it was changed.
Needs Python 3.9 or later and Herdr "min_herdr" (setup/mods.json) or later. An update to a version that is not newer
than the installed one is refused. An unknown option stops before anything changes.

External mods (home/upstream.json) are not shipped as files: each is downloaded from its origin at the recorded
commit (into the repository cache bin/herdr-mod-update uses), then setup/patches/<name>.patch is applied.
"""
import base64
import contextlib
import filecmp
import hashlib
import io
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
SOURCE = REPO / "home"
CATALOGUE = json.loads((REPO / "setup" / "mods.json").read_text(encoding="utf-8"))
AGENTS = json.loads((REPO / "setup" / "agents.json").read_text(encoding="utf-8"))["agents"]
OS = {"Darwin": "macos", "Windows": "windows"}.get(platform.system(), "linux")
VERSION = (REPO / "VERSION").read_text().strip() if (REPO / "VERSION").exists() else "0"
FONT_URL = "https://github.com/ryanoasis/nerd-fonts/releases/latest/download/JetBrainsMono.zip"
# Shared with bin/herdr-mod-update: same folder, same kind of clone (blob-less, no checkout).
CACHE = Path.home() / ".cache" / "herdr-upstream"
PATCHES = REPO / "setup" / "patches"
EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904"
# Mods whose id changed: an install that has the old one gets the new one, with its files and answers (optional mods)
# or its place (base mods: docker became containers when it learned OrbStack).
RENAMED = {"temps": "timesheet", "docker": "containers"}
OLD_NAME = {new: old for old, new in RENAMED.items()}


def renamed(rel, names):
    """rel (a path under home) with its mod folder renamed by names, when it is one of them."""
    parts = rel.split("/")
    if parts[0] == "mods" and len(parts) > 2 and parts[1] in names:
        return "/".join(["mods", names[parts[1]], *parts[2:]])
    return rel


# Base mods the setup no longer ships: an update takes them away (the backup before it keeps them).
RETIRED = ["background-settings"]


def runs_here(m):
    """"os" missing or empty: every system. An empty list hides a renamed mod from the 2026.12.20.8 updater, which
    offered it as new and then refused its unknown id; this code takes it as available everywhere."""
    return not m.get("os") or OS in m["os"]
LANG, STR = "fr", {}


def system_lang():
    """fr when the system is in French, else en (C, POSIX, empty or unreadable included)."""
    try:
        if OS == "macos":
            out = subprocess.run(["defaults", "read", "-g", "AppleLanguages"], capture_output=True, text=True, timeout=5).stdout
        elif OS == "windows":
            import winreg
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Control Panel\International") as key:
                out = winreg.QueryValueEx(key, "LocaleName")[0]
        else:
            out = os.environ.get("LC_ALL") or os.environ.get("LC_MESSAGES") or os.environ.get("LANG") or ""
    except (OSError, subprocess.SubprocessError):
        out = ""
    code = re.search(r'(?:^|[\s"(])([a-z]{2})(?:[-_][A-Za-z]+)?(?=[\s".,]|$)', out, re.M)
    return "fr" if code and code.group(1) == "fr" else "en"


def set_lang(argv, home):
    """--lang, else setup.json's, else --like's (another machine's setup.json), else the system's."""
    global LANG, STR
    lang = argv[argv.index("--lang") + 1] if "--lang" in argv else None
    for f in [home / "setup.json", *([Path(argv[argv.index("--like") + 1]).expanduser()] if "--like" in argv else [])]:
        if lang in ("fr", "en"):
            break
        try:
            lang = json.loads(f.read_text(encoding="utf-8")).get("lang")
        except (OSError, ValueError):
            lang = None
    LANG = lang if lang in ("fr", "en") else system_lang()
    STR = json.loads((REPO / "setup" / "i18n" / f"{LANG}.json").read_text(encoding="utf-8"))


def msg(key, **kw):
    return STR.get(key, key).format(**kw)


def label(m, field="label"):
    return m.get(f"{field}_en", m[field]) if LANG == "en" else m[field]


def which(cmd):
    local = Path.home() / ".local/bin" / cmd
    return shutil.which(cmd) or (str(local) if local.exists() else None)


def agents_found():
    """The agents of setup/agents.json whose command is on this machine (Herdr's own check, knownAgents, asks the login shell)."""
    return [a for a, m in AGENTS.items() if any(which(b) for b in m["bin"])]


def available():
    return [m for m in CATALOGUE["optional"] if runs_here(m)]


def missing(m):
    """What m needs and this machine lacks: one entry per need ("gh or az")."""
    return [" or ".join(alts) for alts in m.get("needs", []) if not any(which(a) for a in alts)]


def herdr_version():
    """herdr-app's version ("herdr-app 0.1.21" -> "0.1.21"), None when it can't be told."""
    app = which("herdr-app")
    try:
        out = subprocess.run([app, "--version"], capture_output=True, text=True, timeout=20).stdout if app else ""
    except (OSError, subprocess.SubprocessError):
        out = ""
    v = re.search(r"\d+(?:\.\d+)+", out)
    return v and v.group(0)


def too_old():
    """Why this Python or Herdr can't run the setup, one message each (empty when both can)."""
    out = [] if sys.version_info >= (3, 9) else [msg("py.pythonOld", have=platform.python_version())]
    have, need = herdr_version(), CATALOGUE.get("min_herdr")
    return out + ([msg("py.herdrOld", have=have, need=need)] if have and need and newer(need, have) else [])


def origin(name, m, dest):
    """Writes m["path"] of m["repo"] at commit m["base"] into dest, byte for byte (no line-ending conversion).
    A "layout:" entry is one file: it lands in dest under its own name."""
    repo = CACHE / m["cache"]
    rel = Path(m["path"]).parent.as_posix() if name.startswith("layout:") else m["path"]
    run = lambda *a, t=120: subprocess.run(["git", "-c", "core.autocrlf=false", *a], capture_output=True, check=True, env=git_env(), timeout=t)
    has = lambda: subprocess.run(["git", "-C", str(repo), "cat-file", "-e", m["base"] + "^{commit}"], capture_output=True).returncode == 0
    try:
        # One line per mod in the terminal: downloaded, or taken from its repository already downloaded (the cache).
        key = "py.downloading" if not (repo / ".git").is_dir() or not has() else "py.fromCache"
        print(msg(key, name=name.removeprefix("layout:"), repo=re.sub(r"^https?://|\.git$", "", m["repo"])), flush=True)
        if not (repo / ".git").is_dir():
            CACHE.mkdir(parents=True, exist_ok=True)
            # Cloned aside, then moved: an interrupted clone never leaves a broken cache.
            tmp = Path(tempfile.mkdtemp(prefix=f".{m['cache']}.", dir=CACHE))
            try:
                run("clone", "-q", "--filter=blob:none", "--no-checkout", m["repo"], str(tmp / "c"), t=300)
                os.replace(tmp / "c", repo)
            finally:
                shutil.rmtree(tmp, ignore_errors=True)
        if not has():
            run("-C", str(repo), "fetch", "-q", "origin", m["base"])
        diff = run("-C", str(repo), "diff", "--binary", "--full-index", "--no-renames", "--no-color", "--no-ext-diff", "--no-textconv",
                   "--src-prefix=a/", "--dst-prefix=b/", f"--relative={rel}", EMPTY_TREE, m["base"], "--", m["path"], t=300).stdout
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired, OSError) as e:
        why = msg("py.noAnswer") if isinstance(e, subprocess.TimeoutExpired) else \
            ((getattr(e, "stderr", None) or b"").decode(errors="replace").strip().splitlines() or [str(e)])[-1]
        sys.exit(msg("py.downloadFailed", repo=m["repo"], why=why))
    if not diff:
        sys.exit(msg("py.pathMissing", path=m["path"], repo=m["repo"], commit=m["base"][:7]))
    apply(diff, dest)


def apply(patch, dest):
    dest.mkdir(parents=True, exist_ok=True)
    # Outside any repository (a temp folder inside one would make git apply paths relative to its root).
    env = {**os.environ, "GIT_CEILING_DIRECTORIES": str(dest.resolve().parent)}
    subprocess.run(["git", "-c", "core.autocrlf=false", "apply", "--binary", "--whitespace=nowarn"], input=patch, cwd=dest,
                   env=env, capture_output=True, check=True)


def external_root(name):
    return Path("layouts") if name.startswith("layout:") else Path("mods") / name


def build(keep):
    """home/ as it is installed: the files the setup ships, plus each external mod this install has (the base ones
    and those kept), from its origin at its base commit with the setup's patch. Raises before anything is written
    when an origin can't be reached. upstream.json lists only the external mods installed."""
    src = Path(tempfile.mkdtemp(prefix="herdr-setup-"))
    try:
        shutil.copytree(SOURCE, src, dirs_exist_ok=True)
        doc = json.loads((SOURCE / "upstream.json").read_text(encoding="utf-8"))
        optional = {m["id"] for m in CATALOGUE["optional"]}
        doc["mods"] = {n: m for n, m in doc["mods"].items() if n not in optional or n in keep}
        fetched = []
        for name, m in doc["mods"].items():
            stage = Path(tempfile.mkdtemp(dir=src.parent, prefix="herdr-mod-"))
            try:
                progress(step="download", current=name)
                origin(name, m, stage)
                patch = PATCHES / (name.replace(":", "_") + ".patch")
                if patch.is_file() and patch.stat().st_size:
                    try:
                        apply(patch.read_bytes(), stage)
                    except subprocess.CalledProcessError as e:
                        sys.exit(msg("py.patchFailed", name=name, error=e.stderr.decode(errors="replace").strip()))
                if not name.startswith("layout:"):
                    remove(src / external_root(name))
                shutil.copytree(stage, src / external_root(name), dirs_exist_ok=True)
                fetched.append(name)
                progress(fetched=fetched)
            finally:
                shutil.rmtree(stage, ignore_errors=True)
        (src / "upstream.json").write_text(json.dumps(doc, indent=2) + "\n", encoding="utf-8")
    except BaseException:
        shutil.rmtree(src, ignore_errors=True)
        raise
    return src


def prune(node, drop):
    """The layout without the blocks in drop; columns and stacks left empty go too."""
    if not isinstance(node, dict):
        return node
    kids = node.get("children")
    if kids is None:
        return None if node.get("id") in drop else node
    kids = [k for k in (prune(k, drop) for k in kids) if k is not None]
    if not kids and node.get("type") in ("column", "row", "stack"):
        return None
    node = {**node, "children": kids}
    if node.get("type") == "stack" and node.get("active") not in {k.get("id") for k in kids}:
        node["active"] = kids[0].get("id")
    return node


def remove(path):
    if path.is_symlink():
        path.unlink()
    elif path.is_dir():
        # A running Herdr can still write into a mod being removed (Windows: "directory not empty"): try again.
        for attempt in range(10):
            try:
                shutil.rmtree(path)
                return
            except OSError:
                if attempt == 9:
                    raise
                time.sleep(0.5)
    elif path.exists():
        path.unlink()


# What a person sets on a layout node by using it: kept from their copy, the rest comes from the setup's.
# The open tab ("active") is not: an update brings the setup's default tab back (Fichiers).
MINE = {"children", "size", "hidden"}
# The root's too, once their layout has it: the wallpaper they chose (an image in backgrounds/, or "canvas").
ROOT_MINE = {"background"}


def merge(mine, shipped, keep_mod):
    """The person's layout updated to the setup's without moving a block they have: where they put it, in what
    order and at what size stays. Node settings come from the setup, the setup's new blocks go after their setup
    neighbour (a new container holds only new blocks), and blocks the setup no longer has are dropped unless
    keep_mod(their mod) (the person's own). A layout whose root changed is the setup's, their wallpaper aside."""
    if mine.get("id") != shipped.get("id"):
        return {**shipped, **{k: mine[k] for k in ROOT_MINE & mine.keys()}}
    mine = json.loads(json.dumps(mine))

    def walk(node, parent=None):
        yield node, parent
        for child in node.get("children", []):
            yield from walk(child, node)

    theirs = {n["id"]: (n, p) for n, p in walk(shipped) if n.get("id")}
    for node, parent in list(walk(mine)):
        mod = (node.get("content") or {}).get("mod")
        if parent and node.get("id") not in theirs and mod and not keep_mod(mod):
            parent["children"].remove(node)
        elif node.get("id") in theirs:
            ship, kept = theirs[node["id"]][0], MINE | (ROOT_MINE & node.keys() if parent is None else set())
            for k in [k for k in node if k not in kept and k not in ship]:
                del node[k]
            node.update({k: v for k, v in ship.items() if k not in kept})
    have = {n["id"]: (n, p) for n, p in walk(mine) if n.get("id")}
    for node, parent in walk(shipped):
        if node.get("id") in have or not parent or parent.get("id") not in theirs:
            continue
        kids = parent["children"]
        before = next((k["id"] for k in reversed(kids[:kids.index(node)]) if k.get("id") in have), None)
        if before:
            _, into = have[before]
            at = into["children"].index(have[before][0]) + 1
        elif parent["id"] in have:
            into, at = have[parent["id"]][0], 0
        else:
            continue
        copy = json.loads(json.dumps(node))

        def strip(n):
            # A block the person has stays where it is: a new container takes only new blocks.
            if "children" in n:
                n["children"] = [k for k in n["children"] if k.get("id") not in have and strip(k)]
            return any(x.get("content") for x, _ in walk(n))

        if not strip(copy):
            continue
        into["children"].insert(at, copy)
        have.update({n["id"]: (n, p or into) for n, p in walk(copy) if n.get("id")})

    return mine


# Files people change on their own machine: shipped on the first install, never overwritten afterwards.
USER_FILES = ["settings.json", "keys.json", "mods/islands-workspace-chrome/settings.json"]
# keys.json is the macOS one; Windows and Linux get this one in its place.
PC_KEYS = "keys.windows-linux.json"
# Shipped only where absent, first install included: never overwritten.
ONCE = ["AGENTS.local.md", "CLAUDE.md"]
BACKUPS_KEPT = 5
OLD_WORKTREES = {"directory": "~/code/worktrees"}
# The setup's files someone changed: merged into each new version; same-line changes wait here for an agent.
MERGE = Path(".merge") / "_setup"
NOT_MERGED = re.compile(r"(^|/)(jsconfig\.json|[^/]*\.d\.ts)$")
NOT_SETUP = {*USER_FILES, *ONCE, "upstream.json", "setup.json", "setup-signers"}
norm = lambda b: b.replace(b"\r\n", b"\n")
digest = lambda b: hashlib.sha256(norm(b)).hexdigest()[:16]


def mergeable(rel):
    """A setup file that stays the setup's once installed: merged with the person's edits, compared, removed when gone.
    Not the person's files, layouts (merge()) or the files Herdr writes."""
    return rel not in NOT_SETUP and not rel.startswith("layouts/") and not NOT_MERGED.search(rel)


def ids(argv, flag):
    return {RENAMED.get(x.strip(), x.strip()) for x in argv[argv.index(flag) + 1].split(",") if x.strip() and x.strip() != "-"} if flag in argv else set()


def renamed_here(home):
    """The new ids of the renamed optional mods this install still has under their old folder (a base mod is always
    installed: it is no answer to record)."""
    optional = {m["id"] for m in CATALOGUE["optional"]}
    return {new for old, new in RENAMED.items() if new in optional and (home / "mods" / old).is_dir()}


def migrate(home):
    """Renamed mods take their new id in place: folder (with the person's files: config.json, data), layout blocks
    (where they were, at their size). Answers in setup.json are mapped by decisions()."""
    # The islands' opacity moved from the mod's settings.json (replaced by each update) to data/, which updates keep.
    opacity = home / "data" / "islands-workspace-chrome" / "opacity.json"
    old = home / "mods" / "islands-workspace-chrome" / "settings.json"
    if old.is_file() and not opacity.exists():
        try:
            s = json.loads(old.read_text(encoding="utf-8"))
            kept = {k: s[k] for k in ("opacity", "main_opacity") if isinstance(s.get(k), (int, float))}
            if kept:
                opacity.parent.mkdir(parents=True, exist_ok=True)
                opacity.write_text(json.dumps(kept, indent=2) + "\n", encoding="utf-8")
        except (OSError, ValueError):
            pass
    # Older versions shipped the publisher's worktree folder in settings.json: taken out when it is still that value.
    settings = home / "settings.json"
    try:
        s = json.loads(settings.read_text(encoding="utf-8"))
        if not (home / ".publish-repo").exists() and isinstance(s, dict) and s.get("worktrees") == OLD_WORKTREES:
            del s["worktrees"]
            settings.write_text(json.dumps(s, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except (OSError, ValueError):
        pass
    for old, new in RENAMED.items():
        src, dst = home / "mods" / old, home / "mods" / new
        if not src.is_dir():
            continue
        if dst.exists():
            shutil.copytree(src, dst, dirs_exist_ok=True)
            remove(src)
        else:
            try:
                os.replace(src, dst)
            except OSError:  # Windows: a running Herdr holds the folder; copy, then remove with retries
                shutil.copytree(src, dst)
                remove(src)
        print(msg("py.renamed", old=old, new=new))
    for f in list((home / "layouts").glob("*.json")) + list((home / "layouts" / ".state").glob("*.json")):
        text = f.read_text(encoding="utf-8")
        try:
            doc = json.loads(text)
        except ValueError:
            continue
        fixed = rename_ids(doc)
        if fixed != doc:
            f.write_text(json.dumps(fixed, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def rename_ids(node):
    """A layout (or Herdr's saved state of one) with the renamed mods' block ids, mod names and node keys."""
    if isinstance(node, list):
        return [rename_ids(n) for n in node]
    if not isinstance(node, dict):
        return node
    out = {}
    for k, v in node.items():
        if k == "nodes" and isinstance(v, dict):  # Herdr's saved sizes, by node id
            out[k] = {RENAMED.get(i, i): rename_ids(n) for i, n in v.items()}
        else:
            out[k] = RENAMED.get(v, v) if k in ("id", "mod", "active") and isinstance(v, str) else rename_ids(v)
    return out


def decisions(home):
    """What setup.json remembers: known (every mod the person decided on), skip, never, later, and the mods
    installed now. A setup.json from before "known" existed: the mods installed or left out then."""
    setup = json.loads((home / "setup.json").read_text(encoding="utf-8")) if (home / "setup.json").exists() else None
    if setup is None:
        return None
    new = lambda xs: {RENAMED.get(x, x) for x in xs}
    installed = {m["id"] for m in CATALOGUE["optional"] if (home / "mods" / m["id"]).is_dir()} | renamed_here(home)
    known = new(setup["known"]) if "known" in setup else new(setup.get("skip", [])) | installed
    return {"known": known, "skip": new(setup.get("skip", [])), "never": new(setup.get("never", [])),
            "later": new(setup.get("later", [])), "installed": installed}


def offers(catalogue, d):
    """The mods to offer: new ones never shown (not in known). Seen ones ("later") and refused ones ("never") are not."""
    supported = [m for m in catalogue if runs_here(m)]
    return [m for m in supported if m["id"] not in d["installed"] | d["never"] | d["known"]]


def stamped(home, kind):
    """<home>.<kind>-<date> that doesn't exist yet (two runs in the same second: the next second)."""
    while True:
        p = home.with_name(f"{home.name}.{kind}-{time.strftime('%Y%m%d-%H%M%S')}")
        if not p.exists():
            return p
        time.sleep(1)


def backup(home):
    """Copies home aside. The config from before the setup's first install goes to <home>.backup-before-volchan-herd
    (or was kept under its older name, .backup-avant-setup) and is never deleted; later copies are dated and only the
    last BACKUPS_KEPT stay (a dated copy without setup.json is from before the setup too: it stays). A first install
    into a missing or empty home leaves an empty first copy: uninstalling puts that emptiness back."""
    first = home.with_name(f"{home.name}.backup-before-volchan-herd")
    had_first = first.exists() or home.with_name(f"{home.name}.backup-avant-setup").exists()
    target = first if not (home / "setup.json").exists() and not had_first else stamped(home, "backup")
    if not home.exists() or not any(home.iterdir()):
        if target == first:
            first.mkdir(parents=True)
            print(msg("py.firstBackup", path=first))
        return
    shutil.copytree(home, target, symlinks=True)
    print(msg("py.firstBackup", path=first) if target == first else msg("py.backup", path=target))
    ours = re.compile(re.escape(home.name) + r"\.backup-\d{8}-\d{6}$")
    dated = sorted(p for p in home.parent.iterdir() if ours.match(p.name) and (p / "setup.json").exists())
    for old in dated[:-BACKUPS_KEPT]:
        shutil.rmtree(old, ignore_errors=True)


def shipped_before(rel, data):
    """Whether data is home/<rel> as some version of the setup shipped it (line endings aside)."""
    try:
        commits = git("log", "--format=%H", "--", f"home/{rel}").split()
        return any(norm(subprocess.run(["git", "-C", str(REPO), "show", f"{c}:home/{rel}"], capture_output=True, timeout=30).stdout) == norm(data)
                   for c in commits)
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired, OSError):
        return False


def tree_at(rev):
    """{path under home: bytes} of the files version rev shipped in home/, read in one git call."""
    names = [n[len("home/"):] for n in git("ls-tree", "-r", "--name-only", rev, "home/").splitlines()]
    out = subprocess.run(["git", "-C", str(REPO), "cat-file", "--batch"], input="".join(f"{rev}:home/{n}\n" for n in names).encode(),
                         capture_output=True, check=True, timeout=120).stdout
    files, at = {}, 0
    for n in names:
        end = out.index(b"\n", at)
        size = int(out[at:end].split()[2])
        files[n], at = out[end + 1:end + 1 + size], end + 2 + size
    return files


def shipped_at(rev, work, tree=None):
    """Reads a file as version rev installed it: home/ from its tag, an external mod rebuilt in work from its origin
    with that version's patch (None when that version didn't ship it). A renamed mod's file is read under its new
    folder, else under the old one (versions from before the rename)."""
    tree, built = tree_at(rev) if tree is None else tree, {}

    def mod(name):
        if name not in built:
            built[name] = None
            doc = json.loads(tree.get("upstream.json") or b"{}").get("mods", {})
            if name in doc:
                dest = work / name
                origin(name, doc[name], dest)
                patch = subprocess.run(["git", "-C", str(REPO), "show", f"{rev}:setup/patches/{name}.patch"], capture_output=True).stdout
                try:
                    if patch:
                        apply(patch, dest)
                    built[name] = dest
                except subprocess.CalledProcessError:
                    pass
        return built[name]

    def read(rel):
        for r in dict.fromkeys([rel, renamed(rel, OLD_NAME)]):
            if r in tree:
                return tree[r]
            parts = r.split("/")
            root = mod(parts[1]) if parts[0] == "mods" and len(parts) > 2 else None
            f = root / "/".join(parts[2:]) if root else None
            if f and f.is_file():
                return f.read_bytes()
        return None
    return read


def edited_here(home, files, base):
    """The one walk over the setup's files a person may have changed: (rel, their bytes, as base shipped it or None)
    for each mergeable rel of files ({rel: the new version's file, or None}) that home has (a renamed mod still under
    its old folder) and that differs from base's copy and from the new one."""
    for rel, new in sorted(files.items()):
        if not mergeable(rel):
            continue
        mine = next((home / r for r in (rel, renamed(rel, OLD_NAME)) if (home / r).is_file()), None)
        if mine is None:
            continue
        ours = mine.read_bytes()
        if new is not None and norm(ours) == norm(new.read_bytes()):
            continue
        old = base(rel)
        if old is None or norm(ours) != norm(old):
            yield rel, ours, old


def local_edits(home, version):
    """For Mises à jour: the setup's files changed here since version (external mods compared with that version's
    origin + patch), and the ones waiting for an agent in .merge/_setup."""
    plan = home / MERGE / "merge.json"
    staged = json.loads(plan.read_text(encoding="utf-8")) if plan.is_file() else {}
    edited = []
    try:
        if not (home / ".publish-repo").exists():
            tree = tree_at(f"v{version}")
            external = [n for n in json.loads(tree.get("upstream.json") or b"{}").get("mods", {}) if not n.startswith("layout:")]
            files = dict.fromkeys(tree)
            files.update((f.relative_to(home).as_posix(), None) for n in external for f in (home / "mods" / n).rglob("*") if f.is_file())
            # --check prints JSON: the download lines go to stderr.
            with tempfile.TemporaryDirectory() as work, contextlib.redirect_stdout(sys.stderr):
                for rel, _, old in edited_here(home, files, shipped_at(f"v{version}", Path(work), tree)):
                    if old is not None and b"\0" not in old:
                        edited.append(rel)
    except (SystemExit, subprocess.SubprocessError, OSError):
        pass
    return {"edited": edited, "conflicts": staged.get("files", []) if staged.get("from") == version else [], "merge_dir": str(home / MERGE)}


def merge3(ours, base, new):
    """git merge-file on the three versions, line endings made LF first: (merged bytes, number of conflicts)."""
    with tempfile.TemporaryDirectory() as d:
        paths = [Path(d) / n for n in ("local", "base", "setup")]
        for p, b in zip(paths, (ours, base, new)):
            p.write_bytes(norm(b))
        r = subprocess.run(["git", "merge-file", "-p", "-L", "local", "-L", "base", "-L", "setup", *map(str, paths)], capture_output=True)
        return r.stdout, max(r.returncode, 0)


def edits(src, home):
    """The setup's files changed in home since the installed version, as they go in: the person's file when the
    new version left it alone, else both merged. Same-line changes are staged in .merge/_setup with conflict markers,
    and the update stops there, before anything changes; once an agent resolved them, the next run takes them."""
    prev = read_setup(home)
    if not prev or (home / ".publish-repo").exists():
        return {}
    rev = f"v{prev['version']}"
    if subprocess.run(["git", "-C", str(REPO), "rev-parse", "-q", "--verify", f"{rev}^{{commit}}"], capture_output=True).returncode:
        return {}
    staged = home / MERGE
    plan = json.loads((staged / "merge.json").read_text(encoding="utf-8")) if (staged / "merge.json").is_file() else {}
    resolved = set(plan.get("files", [])) if plan.get("from") == prev["version"] and plan.get("to") == VERSION else set()
    files = {f.relative_to(src).as_posix(): f for f in src.rglob("*") if f.is_file()}
    out, conflicts = {}, {}
    with tempfile.TemporaryDirectory() as work:
        for rel, ours, old in edited_here(home, files, shipped_at(rev, Path(work))):
            new = files[rel].read_bytes()
            if rel in resolved and (staged / rel).is_file() and b"<<<<<<< local" not in (staged / rel).read_bytes():
                out[rel] = (staged / rel).read_bytes()
            elif old is not None and norm(new) == norm(old):
                out[rel] = ours
            elif old is None or b"\0" in ours + new:
                # Nothing to merge with (a file that version never shipped) or a binary both sides changed: the new one goes in.
                print(msg("py.editReplaced", file=rel))
            else:
                merged, n = merge3(ours, old, new)
                (conflicts if n else out)[rel] = merged
    if conflicts:
        remove(staged)
        for rel, data in conflicts.items():
            (staged / rel).parent.mkdir(parents=True, exist_ok=True)
            (staged / rel).write_bytes(data)
        (staged / "merge.json").write_text(json.dumps({"from": prev["version"], "to": VERSION, "files": sorted(conflicts)}, indent=2) + "\n", encoding="utf-8")
        sys.exit(msg("py.conflicts", n=len(conflicts), files=", ".join(sorted(conflicts)), path=staged))
    return out


# Where Herdr follows an install it started (--progress): a mod reload or a window reload can't lose it.
PROGRESS = None


def progress(**kw):
    """Updates the progress file (home/.setup-run.json) when --progress asked for one."""
    if PROGRESS is None:
        return
    try:
        doc = json.loads(PROGRESS.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        doc = {}
    doc.update(kw, at=time.time())
    tmp = PROGRESS.with_suffix(".tmp")
    tmp.write_text(json.dumps(doc, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, PROGRESS)


def copy_changed(src, dst):
    """copytree's copy: a file already there with the same bytes is left alone, so Herdr reloads only the mods that change."""
    if os.path.isfile(dst) and filecmp.cmp(src, dst, shallow=False):
        return dst
    return shutil.copy2(src, dst)


def write_changed(path, data):
    if not (path.is_file() and path.read_bytes() == data):
        path.write_bytes(data)


def install(home, keep, known=None, never=(), later=(), no_backup=False):
    # Downloads first: an origin out of reach stops here, before anything in home changes.
    src = build(keep)
    try:
        return install_from(src, home, keep, known, never, later, no_backup)
    finally:
        shutil.rmtree(src, ignore_errors=True)


# A removed mod's own settings (mods/<id>/config.json): kept here, put back when the mod is installed again.
REMOVED_KEPT = "data/removed-mods"


def install_from(src, home, keep, known, never, later, no_backup=False):
    changed = edits(src, home)
    # The first install always makes its copy: --no-backup only skips a dated one within a batch.
    if not (no_backup and (home / "setup.json").exists()):
        backup(home)
    migrate(home)
    # A leftover retired mod is harmless: one that can't be removed must not stop the update.
    for name in RETIRED:
        try:
            remove(home / "mods" / name)
        except OSError as e:
            print(f"warning: {home / 'mods' / name} not removed: {e}", file=sys.stderr)
    # Only an update keeps them: a first install over Herdr's own defaults brings the setup's.
    mine = {f: (home / f).read_bytes() for f in USER_FILES if (home / f).is_file()} if (home / "setup.json").exists() else {}
    once = {f: (home / f).read_bytes() for f in ONCE if (home / f).is_file()}
    mine.update({f: data for f, data in once.items() if not (f == "CLAUDE.md" and shipped_before(f, data))})
    layout = home / "layouts" / f"{CATALOGUE['layout']}.json"
    theirs = json.loads(layout.read_text(encoding="utf-8")) if (home / "setup.json").exists() and layout.is_file() else None
    drop = [m for m in CATALOGUE["optional"] if m["id"] not in keep]
    # Left-out mods are never copied: a running Herdr would load them, then Windows can't delete the folder.
    left_out = {src / "mods" / m["id"] for m in drop} | {src / f for m in drop for f in m.get("files", [])}
    going = {f.relative_to(src).as_posix(): f for f in src.rglob("*") if f.is_file() and not (left_out & {f, *f.parents})}
    shipped = {rel: digest(f.read_bytes()) for rel, f in going.items() if mergeable(rel)}
    # What stays the person's goes into the copy itself: an update cut short never leaves the setup's version of a file
    # they changed. Outside macOS Herdr reads cmd as the Windows / Super key: those machines get Ctrl-based keys,
    # unless the person changed the shipped ones.
    keys = OS != "macos" and ("keys.json" not in mine or shipped_before("keys.json", mine["keys.json"]))
    for f, data in {**changed, **mine, **({"keys.json": (src / PC_KEYS).read_bytes()} if keys else {})}.items():
        (src / f).parent.mkdir(parents=True, exist_ok=True)
        (src / f).write_bytes(data)
    back = [i for i in keep if (home / REMOVED_KEPT / i / "config.json").is_file()]
    for i in back:
        if not (src / "mods" / i / "config.json").exists() and (src / "mods" / i).is_dir():
            shutil.copy2(home / REMOVED_KEPT / i / "config.json", src / "mods" / i / "config.json")
    first = read_setup(home) is None
    replaced = [f for f in ("settings.json", "keys.json") if first and (home / f).is_file() and norm((home / f).read_bytes()) != norm((src / f).read_bytes())]
    progress(step="install", current=None)
    shutil.copytree(src, home, dirs_exist_ok=True, copy_function=copy_changed, ignore=lambda d, names: [n for n in names if Path(d) / n in left_out])
    if changed:
        print(msg("py.editsKept", n=len(changed)))
    remove(home / MERGE)
    for i in back:
        remove(home / REMOVED_KEPT / i)
    for m in drop:
        mod = home / "mods" / m["id"]
        if (mod / "config.json").is_file():
            (home / REMOVED_KEPT / m["id"]).mkdir(parents=True, exist_ok=True)
            shutil.copy2(mod / "config.json", home / REMOVED_KEPT / m["id"] / "config.json")
        remove(mod)
        # data/ is the person's (and a helper there, like the calendar's, keeps what macOS allowed it): it stays.
        for f in m.get("files", []):
            if not f.startswith("data/"):
                remove(home / f)
    stale(home, shipped)
    tree = json.loads(layout.read_text(encoding="utf-8"))
    if theirs:
        # ponytail: a block of a setup mod that the setup dropped goes, even one the person added; keep the last shipped layout if that bites
        tree = merge(theirs, tree, lambda mod: (home / "mods" / mod).is_dir() and not (src / "mods" / mod).is_dir())
    write_changed(layout, (json.dumps(prune(tree, {b for m in drop for b in m["blocks"]}), ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
    for f in (home / "bin").glob("*"):
        f.chmod(0o755)
    if OS == "macos" and (home / "data/calendar/today").exists():
        (home / "data/calendar/today").chmod(0o755)
    skip = sorted(m["id"] for m in CATALOGUE["optional"] if m["id"] not in keep)
    known = sorted(known if known is not None else {m["id"] for m in CATALOGUE["optional"]})
    prev = read_setup(home)
    # The agents and Claude Code accounts chosen in Herdr stay; a first install applies the agents found, Claude Code as the
    # main one when it is there. "welcomed" absent: the chrome opens Volchan's Herd's welcome once, at the next Herdr launch;
    # an update marks it done, so an existing install never sees it.
    kept = {k: prev[k] for k in ("agents", "main_agent", "claude_accounts_off", "welcomed") if k in prev} if prev is not None else first_agents()
    if prev is not None:
        kept.setdefault("welcomed", True)
    repo = origin_url()
    write_setup(home, {"source": str(REPO), **({"repo": repo} if repo else {}), "version": VERSION, "lang": LANG, "skip": skip, "known": known,
                       "never": sorted(set(never) - keep), "later": sorted(set(later) - keep), "agents_found": agents_found(), **kept,
                       "mods": sorted(keep), "files": shipped})
    # The publisher's key, kept from the first install on: later versions must be signed with it.
    if not (home / "setup-signers").exists():
        shutil.copyfile(REPO / "setup" / "allowed_signers", home / "setup-signers")
    return replaced


def origin_url():
    """The clone's public address (setup.json "repo"): Volchan's Herd gives it back in its git clone command when the clone
    is gone. An SSH remote is written as https; none (not a git clone): ""."""
    try:
        url = subprocess.run(["git", "-C", str(REPO), "remote", "get-url", "origin"], capture_output=True, text=True, timeout=10).stdout.strip()
    except (OSError, subprocess.TimeoutExpired):
        return ""
    return re.sub(r"^git@([^:]+):", r"https://\1/", url)


def stale(home, shipped):
    """Takes away the files the installed version shipped and this one doesn't, inside the setup's folders but data/, when
    they are still as shipped; one the person changed stays, and is listed. setup.json's "files" ({path: digest}) says what
    was shipped; an install from before it falls back on its version's tag (home/ only)."""
    prev = read_setup(home)
    if prev is None or (home / ".publish-repo").exists():
        return
    before = prev.get("files") if isinstance(prev.get("files"), dict) else None
    if before is None:
        try:
            before = {rel: digest(data) for rel, data in tree_at(f"v{prev['version']}").items() if mergeable(rel)}
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired, OSError, KeyError):
            return
    kept = []
    for rel, was in sorted(before.items()):
        rel = renamed(rel, RENAMED)
        f = home / rel
        if rel in shipped or "/" not in rel or rel.startswith("data/") or not mergeable(rel) or not f.is_file():
            continue
        if digest(f.read_bytes()) != was:
            kept.append(rel)
            continue
        f.unlink()
        for d in f.parents:
            if d == home or any(d.iterdir()):
                break
            d.rmdir()
    if kept:
        print(msg("py.staleKept", n=len(kept), files=", ".join(kept)))


def read_setup(home):
    try:
        return json.loads((home / "setup.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def write_setup(home, data):
    (home / "setup.json").write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def set_agents(home, chosen, main, accounts=None):
    """Records the agents the person uses and applies what the setup adds for each (Claude Code only, for now).
    accounts: the Claude Code accounts (folders) checked in Volchan's Herd; the others are recorded as left out."""
    setup = read_setup(home)
    if setup is None:
        sys.exit(msg("py.notInstalled", home=home))
    unknown = [a for a in chosen if a not in AGENTS]
    if unknown or (main and main not in chosen):
        sys.exit(msg("py.unknownAgents", agents=", ".join(unknown or [main]), known=", ".join(AGENTS)))
    main = main or (chosen[0] if chosen else None)
    setup.update(agents=chosen, main_agent=main, agents_found=agents_found())
    if accounts is not None:
        checked = {Path(os.path.expanduser(a)) for a in accounts} | set(rule_dirs())
        setup["claude_accounts_off"] = [str(d) for d in claude_dirs(home) if d not in checked]
    write_setup(home, setup)
    if uses_claude(setup):
        claude_setup(home, (home / "mods" / "session-bar").is_dir())
    print(msg("py.agentsSet", agents=", ".join(chosen) or "-", main=main or "-"))


def first_agents():
    """The agents a first install applies: those found, Claude Code first. None found: nothing recorded (Claude Code
    keeps its bits, as before a choice)."""
    found = agents_found()
    return {"agents": found, "main_agent": "claude" if "claude" in found else found[0]} if found else {}


def uses_claude(setup):
    """Before a choice is made in Herdr, Claude Code gets its bits when it is there, as it always did."""
    return "claude" in setup.get("agents", ["claude"])


def font_dir():
    if OS == "macos":
        return Path.home() / "Library/Fonts"
    if OS == "windows":
        return Path(os.environ["LOCALAPPDATA"]) / "Microsoft/Windows/Fonts"
    return Path.home() / ".local/share/fonts"


def install_font():
    target = font_dir()
    if list(target.glob("JetBrainsMonoNerdFont-*.ttf")):
        return
    print(msg("py.font"))
    try:
        data = urllib.request.urlopen(FONT_URL, timeout=120).read()
    except OSError as e:
        print(msg("py.fontFailed", error=e))
        return
    target.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        names = [n for n in z.namelist() if n.startswith("JetBrainsMonoNerdFont-") and n.endswith(".ttf")]
        for n in names:
            (target / Path(n).name).write_bytes(z.read(n))
    if OS == "windows":
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows NT\CurrentVersion\Fonts", 0, winreg.KEY_SET_VALUE) as key:
            for n in names:
                winreg.SetValueEx(key, f"{Path(n).stem} (TrueType)", 0, winreg.REG_SZ, str(target / Path(n).name))
    elif OS == "linux" and shutil.which("fc-cache"):
        subprocess.run(["fc-cache", "-f", str(target)], capture_output=True)


def claude_bin():
    return shutil.which("claude") or shutil.which(str(Path.home() / ".local/bin/claude"))


# Claude Code's accounts: config folders, found the way the mods' claude-accounts.js finds them (keep both in step).
CLAUDE_PROFILES = (".zshrc", ".zprofile", ".zshenv", ".bashrc", ".bash_profile", ".profile", ".config/fish/config.fish",
                   ".config/powershell/Microsoft.PowerShell_profile.ps1", "Documents/PowerShell/Microsoft.PowerShell_profile.ps1",
                   "Documents/WindowsPowerShell/Microsoft.PowerShell_profile.ps1")
# CLAUDE_CONFIG_DIR=x (sh, env, programs.json), set -gx CLAUDE_CONFIG_DIR x (fish), $env:CLAUDE_CONFIG_DIR = 'x'
# (PowerShell); not $CLAUDE_CONFIG_DIR or ${CLAUDE_CONFIG_DIR...}, which read it.
CLAUDE_SETS = re.compile(r"""(?<![\w${])CLAUDE_CONFIG_DIR(?:[ \t]*=[ \t]*|[ \t]+)(?:"([^"\n]*)"|'([^'\n]*)'|([^\s"';|&)]+))""")


def expand_dir(raw, h):
    """A folder as a profile writes it, with the home put in; None when it can't be told (another variable, relative)."""
    d = re.sub(r"^~(?=$|[\\/])", lambda _: str(h), raw.strip())
    d = re.sub(r"\$\{HOME\}|\$HOME\b|\$env:(?:HOME|USERPROFILE)\b|%USERPROFILE%", lambda _: str(h), d, flags=re.I)
    return None if re.search(r"[$%`]", d) or not re.match(r"(/|[a-z]:[\\/]|\\\\)", d, re.I) else Path(d)


# Volchan's Herd › Claude accounts: the rules by folder of this machine ("" = ~/.claude), and the marked line that
# loads them in the shell profiles (taken out by --uninstall; the rules stay).
CLAUDE_RULES = ".local/state/herdr/claude-accounts.json"
CLAUDE_HOOK_MARK = "# herdr claude accounts"
CLAUDE_HOOK_FILES = (".zshenv", ".bashrc", ".bash_profile", ".bash_login", ".profile", "Documents/PowerShell/Microsoft.PowerShell_profile.ps1",
                     "Documents/WindowsPowerShell/Microsoft.PowerShell_profile.ps1")


def rule_dirs():
    """The accounts the rules by folder use (the default one and each rule's), existing folders only."""
    h = Path.home()
    try:
        cfg = json.loads((h / CLAUDE_RULES).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []
    raw = [cfg.get("default", ""), *(r.get("dir", "") for r in cfg.get("rules", []) if isinstance(r, dict))]
    dirs = [Path(d) if d else h / ".claude" for d in raw if isinstance(d, str)]
    return [d for i, d in enumerate(dirs) if d.is_dir() and d not in dirs[:i]]


def unhook_rules():
    """Takes the marked line out of the shell profiles (a file left empty that way goes)."""
    for rel in CLAUDE_HOOK_FILES:
        f = Path.home() / rel
        try:
            text = f.read_text(encoding="utf-8-sig")
        except (OSError, ValueError):
            continue
        if CLAUDE_HOOK_MARK not in text:
            continue
        rest = "".join(l for l in text.splitlines(True) if CLAUDE_HOOK_MARK not in l)
        if rest.strip():
            f.write_text(rest, encoding="utf-8-sig" if f.suffix == ".ps1" else "utf-8")
        else:
            f.unlink()


def claude_on(home, dirs):
    """--claude-on: the setup's additions in these accounts (a rule now uses them), no longer left out."""
    setup = read_setup(home)
    if setup is None:
        sys.exit(msg("py.notInstalled", home=home))
    dirs = [Path(os.path.expanduser(d)) for d in dirs]
    setup["claude_accounts_off"] = [d for d in setup.get("claude_accounts_off", []) if Path(d) not in dirs]
    write_setup(home, setup)
    on = [d for d in dirs if d.is_dir()]
    for d in on:
        claude_open_here(home, d)
    if on and (home / "mods" / "session-bar").is_dir():
        install_claude_plugin(on)
    print(msg("py.claudeOn", dirs=", ".join(str(d) for d in on) or "-"))


def claude_dirs(home):
    """Claude Code's accounts here, ~/.claude first: each ~/.claude-* with its .claude.json, then each existing folder a
    shell profile or programs.json sets CLAUDE_CONFIG_DIR to (a hook by folder, an alias, an env ... claude agent), then
    those the rules by folder use."""
    h = Path.home()
    found = [h / ".claude", *sorted(p for p in h.glob(".claude-*") if (p / ".claude.json").is_file())]
    for f in [*(h / p for p in CLAUDE_PROFILES), home / "programs.json"]:
        try:
            lines = f.read_text(encoding="utf-8").splitlines()
        except (OSError, ValueError):
            continue
        for line in (l for l in lines if not l.lstrip().startswith("#")):
            for m in CLAUDE_SETS.finditer(line):
                d = expand_dir(next(g for g in m.groups() if g is not None), h)
                if d and d.is_dir():
                    found.append(d)
    found += rule_dirs()
    return [d for i, d in enumerate(found) if d not in found[:i]]


def claude_env(d):
    """The environment that runs Claude Code under account d: the default one with CLAUDE_CONFIG_DIR unset (set to
    ~/.claude, it is another login on macOS)."""
    env = {k: v for k, v in os.environ.items() if k != "CLAUDE_CONFIG_DIR"}
    return env if d == Path.home() / ".claude" else {**env, "CLAUDE_CONFIG_DIR": str(d)}


def claude_setup(home, plugin):
    """What the setup adds to Claude Code, in each account not left out in Volchan's Herd; taken out of those left out."""
    off = {Path(d) for d in (read_setup(home) or {}).get("claude_accounts_off", [])}
    dirs = claude_dirs(home)
    on = [d for d in dirs if d not in off]
    for d in on:
        claude_open_here(home, d)
    if plugin:
        install_claude_plugin(on)
    if any(d in off for d in dirs):
        unclaude(home, [d for d in dirs if d in off])


def install_claude_plugin(dirs):
    """session-bar's Claude Code half (it writes the meters the bar shows), from this repository's marketplace, in each
    account."""
    claude = claude_bin()
    if not claude:
        print(msg("py.noClaude"))
        return
    for d in dirs:
        run = lambda *a: subprocess.run([claude, "plugin", *a], capture_output=True, text=True, timeout=300, env=claude_env(d))
        run("marketplace", "add", (REPO / "claude-plugins").as_posix())  # fails harmlessly when already added
        run("marketplace", "update", "herdr-setup")
        r = run("install", "session-bar@herdr-setup")
        if r.returncode:  # already installed: bring it to this repository's version
            r = run("update", "session-bar@herdr-setup")
        if r.returncode:
            print(msg("py.pluginFailed", error=((r.stderr or r.stdout).strip().splitlines() or [""])[-1]))


# A Windows PC that runs an SSH server: a core started over SSH before logon locks the desktop Herdr out of its pipe.
# At logon the elevated task stops such a core and, when no core runs in the desktop session, runs the unelevated one,
# which starts it there (bin/herdr-core-guard.ps1 -Start): sessions can be resumed without opening Herdr first.
CORE_TASKS = ("Herdr core guard", "Herdr core start")
# What the elevated task runs, inline: nothing the user can write (no script or program of the home, no module or
# profile loaded, paths from the system folder). It stops each core ("serve") in session 0, where SSH runs, then runs the
# start task unless a core runs in another session; Herdr on another machine may start one again meanwhile: up to 3 tries.
CORE_GUARD_PS = (
    "$s=[Environment]::SystemDirectory;"
    "$f={@(([wmisearcher]\"SELECT ProcessId,SessionId,CommandLine FROM Win32_Process WHERE Name='herdr-core.exe' OR Name='hc.exe'\").Get()"
    "|?{\"$($_.CommandLine)\" -match '\\sserve(\\s|$)'})};"
    "for($i=0;$i -lt 3;$i++){foreach($p in @(&$f|?{$_.SessionId -eq 0})){try{[Diagnostics.Process]::GetProcessById([int]$p.ProcessId).Kill()}catch{}};"
    "if(@(&$f|?{$_.SessionId -ne 0}).Count){break};"
    f"&\"$s\\schtasks.exe\" /run /tn '{CORE_TASKS[1]}'|Out-Null;"
    "for($j=0;$j -lt 40 -and -not @(&$f|?{$_.SessionId -ne 0}).Count;$j++){[Threading.Thread]::Sleep(500)}}")


def enc(script):
    return base64.b64encode(script.encode("utf-16-le")).decode()


def powershell(script, elevated=False):
    """True when the script succeeded. elevated: through one UAC prompt, unless this process already is."""
    if elevated and not __import__("ctypes").windll.shell32.IsUserAnAdmin():
        script = ("try { exit (Start-Process powershell -Verb RunAs -Wait -PassThru -WindowStyle Hidden -ArgumentList "
                  f"'-NoProfile','-EncodedCommand','{enc(script)}').ExitCode }} catch {{ exit 1 }}")
    return subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-EncodedCommand", enc(script)], capture_output=True).returncode == 0


def psq(s):
    return "'" + str(s).replace("'", "''") + "'"


def core_tasks_ps(guard, user):
    task = lambda name, level, arg, trigger="": (
        f"Register-ScheduledTask {psq(name)} -Force -Settings $s{trigger} -Principal (New-ScheduledTaskPrincipal -UserId $u "
        f"-LogonType Interactive -RunLevel {level}) -Action (New-ScheduledTaskAction -Execute $h -Argument ($ps + {psq(arg)})) | Out-Null")
    return "\n".join([
        "$ErrorActionPreference = 'Stop'", f"$u = {psq(user)}",
        "$h = Join-Path ([Environment]::SystemDirectory) 'conhost.exe'",
        "$ps = '--headless \"' + (Join-Path ([Environment]::SystemDirectory) 'WindowsPowerShell\\v1.0\\powershell.exe') + '\" -NoProfile -NonInteractive -WindowStyle Hidden '",
        "$s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit 0",
        task(CORE_TASKS[0], "Highest", f"-EncodedCommand {enc(CORE_GUARD_PS)}", " -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $u)"),
        task(CORE_TASKS[1], "Limited", f'-ExecutionPolicy Bypass -File "{guard}" -Start')])


def core_guard(home):
    guard = home / "bin" / "herdr-core-guard.ps1"
    if OS != "windows" or not guard.exists() or subprocess.run(["sc", "query", "sshd"], capture_output=True).returncode:
        return
    # Tasks from before the elevated part ran inline are replaced (one UAC prompt).
    there = "; ".join(f'if (-not "$((Get-ScheduledTask {psq(t)} -ErrorAction SilentlyContinue).Actions.Arguments)".Contains({psq(arg)})) {{ exit 1 }}'
                      for t, arg in zip(CORE_TASKS, (enc(CORE_GUARD_PS), f'"{guard}" -Start')))
    if powershell(there):
        return
    print(msg("py.coreGuard"))
    if not powershell(core_tasks_ps(guard, os.environ["USERNAME"]), elevated=True):
        print(msg("py.coreGuardRefused", guard=guard))


def uncore_guard():
    names = ",".join(map(psq, CORE_TASKS))
    if OS == "windows" and powershell(f"if (-not (Get-ScheduledTask {names} -ErrorAction SilentlyContinue)) {{ exit 1 }}") \
            and not powershell(f"Unregister-ScheduledTask {names} -Confirm:$false -ErrorAction Stop", elevated=True):
        print(msg("py.coreGuardKept"))

# Pages opened by Claude Code on this machine (artifacts, Plannotator's review) open where the person looks: on the
# machine whose Herdr app shows the terminal (bin/herdr-open-url decides, the port-forward mod there opens them), in the
# browser Volchan's Herd › Browsers chose for their folder. BROWSER too (gh, Python's webbrowser), on macOS and Linux:
# Windows programs can't run a script as a browser command.
OPEN_HOOK_MATCHER = "Artifact|mcp__.*artifacts.*__(publish_version|publish_files|edit_version|create_from_type)"
OLD_OPEN_HOOKS = ("herdr-open-artifact", "herdr-open-url")
# Each Plannotator review takes a free port (PLANNOTATOR_PORT=0: unset, its remote mode falls back to 19432), so agents
# read it from the review's session file. Any line naming that folder or PLANNOTATOR_PORT counts as already there.
PLANNOTATOR_RULE = "- Never pick or assume a Plannotator port: read the review's URL (`url`) in `~/.plannotator/sessions/<pid>.json`."


def plannotator_here():
    return bool(shutil.which("plannotator") or shutil.which(str(Path.home() / ".local/bin/plannotator")))


def claude_rule(account, add):
    """The Plannotator line in the account's CLAUDE.md: added once, taken out only as written; a file left empty that
    way goes."""
    f = account / "CLAUDE.md"
    text = f.read_text(encoding="utf-8") if f.is_file() else ""
    lines = text.splitlines()
    if add:
        if not any("~/.plannotator/sessions" in l or "PLANNOTATOR_PORT" in l for l in lines):
            f.write_text(text.rstrip("\n") + ("\n\n" if text.strip() else "") + PLANNOTATOR_RULE + "\n", encoding="utf-8")
    elif PLANNOTATOR_RULE in lines:
        rest = "\n".join(l for l in lines if l != PLANNOTATOR_RULE).strip("\n")
        if rest:
            f.write_text(rest + "\n", encoding="utf-8")
        else:
            f.unlink()


def claude_open_here(home, account):
    node = shutil.which("node")
    settings = account / "settings.json"
    if not node or not settings.parent.is_dir():
        return
    try:
        data = json.loads(settings.read_text(encoding="utf-8")) if settings.exists() else {}
    except ValueError:
        print(msg("py.settingsUnreadable", path=settings))
        return
    script = home / "bin" / "herdr-open-url"
    browser = home / "bin" / "herdr-open-url.vbs" if os.name == "nt" else script
    env = data.setdefault("env", {})
    env.pop("PLANNOTATOR_REMOTE", None)
    env.update(CLAUDE_CODE_ARTIFACT_AUTO_OPEN="0", PLANNOTATOR_PORT="0", PLANNOTATOR_BROWSER=str(browser))
    if os.name != "nt":
        env["BROWSER"] = str(script)
    if plannotator_here():
        claude_rule(account, True)
    post = data.setdefault("hooks", {}).setdefault("PostToolUse", [])
    post[:] = [e for e in post if not any(w in json.dumps(e) for w in OLD_OPEN_HOOKS)]
    post.append({"matcher": OPEN_HOOK_MATCHER, "hooks": [{"type": "command", "command": (f'"{node}" ' if os.name == "nt" else "") + f'"{script}" --hook', "timeout": 5}]})
    text = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
    if settings.exists() and settings.read_text(encoding="utf-8") == text:
        return
    if settings.exists() and not settings.with_name("settings.json.bak-herdr-open").exists():
        shutil.copy2(settings, settings.with_name("settings.json.bak-herdr-open"))
    settings.write_text(text, encoding="utf-8")
    if os.name != "nt":
        script.chmod(0o755)


def set_aside(home, first):
    """Moves the current config aside whole (<home>.removed-<date>, nothing deleted) and copies the first backup back;
    without one (deleted), home stays empty and Herdr starts from its own settings. Herdr runs meanwhile: entries it
    holds open (its socket) stay, the rest is moved."""
    removed = stamped(home, "removed")
    removed.mkdir()
    for entry in list(home.iterdir()):
        if entry.suffix == ".sock":
            continue
        try:
            shutil.move(str(entry), str(removed / entry.name))
        except OSError:
            pass
    if first:
        shutil.copytree(first, home, symlinks=True, dirs_exist_ok=True, ignore=shutil.ignore_patterns("*.sock"))
    return removed


def uninstall(home, restart=False):
    """Back to the config from before the setup (set_aside), and what the setup added to Claude Code taken out."""
    first = next((b for b in (home.with_name(f"{home.name}.backup-before-volchan-herd"), home.with_name(f"{home.name}.backup-avant-setup")) if b.is_dir()), None)
    removed = set_aside(home, first)
    unclaude(home)
    unhook_rules()
    uncore_guard()
    print(msg("py.uninstalled", path=removed) if first else msg("py.resetDefaults", path=removed))
    if restart:
        subprocess.run(["herdr-app", "do", "app.restart"], capture_output=True, timeout=30)


def unclaude(home, dirs=None):
    """Takes out of each account's settings.json (every account by default) what claude_open_here put there, and the
    session-bar plugin."""
    claude = claude_bin()
    for d in claude_dirs(home) if dirs is None else dirs:
        if not d.is_dir():
            continue
        claude_rule(d, False)
        settings = d / "settings.json"
        try:
            data = json.loads(settings.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            data = None
        if data:
            env = data.get("env", {})
            if str(home) in env.get("PLANNOTATOR_BROWSER", ""):
                for k in ("PLANNOTATOR_BROWSER", "PLANNOTATOR_PORT", "CLAUDE_CODE_ARTIFACT_AUTO_OPEN"):
                    env.pop(k, None)
            if str(home) in env.get("BROWSER", ""):
                env.pop("BROWSER")
            post = data.get("hooks", {}).get("PostToolUse")
            if post is not None:
                post[:] = [e for e in post if not any(w in json.dumps(e) for w in OLD_OPEN_HOOKS)]
            text = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
            if settings.read_text(encoding="utf-8") != text:
                settings.write_text(text, encoding="utf-8")
        if claude:
            for args in (["uninstall", "session-bar@herdr-setup"], ["marketplace", "remove", "herdr-setup"]):
                subprocess.run([claude, "plugin", *args], capture_output=True, timeout=120, env=claude_env(d))


# Never a credential prompt or a browser window from the hourly background check: it fails instead.
def git_env():
    ssh = os.environ.get("GIT_SSH_COMMAND") or subprocess.run(["git", "-C", str(REPO), "config", "core.sshCommand"], capture_output=True, text=True).stdout.strip() or "ssh"
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GCM_INTERACTIVE": "never"}
    return env if os.environ.get("GIT_SSH") else {**env, "GIT_SSH_COMMAND": f"{ssh} -o BatchMode=yes"}


def git(*args):
    return subprocess.run(["git", "-C", str(REPO), *args], capture_output=True, text=True, encoding="utf-8", check=True, env=git_env(), timeout=120).stdout.strip()


def newer(a, b):
    key = lambda v: [int(x) if x.isdigit() else 0 for x in v.split(".")]
    return key(a) > key(b)


def changes(changelog, since):
    """Changelog lines of the versions newer than since, newest first: {"version", "notes": [...]}."""
    out, cur = [], None
    for line in changelog.splitlines():
        if line.startswith("## "):
            cur = {"version": line[3:].strip(), "notes": []}
            if newer(cur["version"], since):
                out.append(cur)
            else:
                cur = None
        elif cur is not None and line.startswith("- "):
            cur["notes"].append(line[2:].strip())
    return out


def check(home):
    installed = json.loads((home / "setup.json").read_text(encoding="utf-8"))["version"]
    branch = git("rev-parse", "--abbrev-ref", "HEAD")
    git("fetch", "-q", "origin", branch)
    latest = git("show", f"origin/{branch}:VERSION")
    log = changelog(f"origin/{branch}") if newer(latest, installed) else ""
    # New mods come with the next version: offered from its catalogue; installing afterwards uses this one.
    fresh = json.loads(git("show", f"origin/{branch}:setup/mods.json"))["optional"]
    d = decisions(home)
    card = lambda m: {"id": m["id"], "label": label(m), "desc": label(m, "desc"), "later": m["id"] in d["later"], "never": m["id"] in d["never"],
                      "recommended": bool(m.get("recommend"))}
    offer = [card(m) for m in offers(fresh, d)]
    rest = [card(m) for m in available() if m["id"] not in d["installed"]]
    return {**local_edits(home, installed), "current": installed, "latest": latest, "update": newer(latest, installed), "notes": changes(log, installed),
            "offer": offer, "new": sum(1 for m in offer if not m["later"]), "available": rest}


def changelog(rev):
    """The changelog in the person's language (CHANGELOG.fr.md in French), else the English one."""
    names = ["CHANGELOG.fr.md", "CHANGELOG.md"] if LANG == "fr" else ["CHANGELOG.md"]
    for name in names:
        try:
            return git("show", f"{rev}:{name}")
        except subprocess.CalledProcessError:
            pass
    return ""


def signed_head(home, branch):
    """The commit of the newest version, once its tag is signed by the key kept at install, is what the branch points to
    and is newer than the installed version: an older signed version (a replayed one) is refused; the same one only
    when it is what the clone already has (a reinstall)."""
    here = git("rev-parse", "HEAD")
    git("fetch", "-q", "-f", "--tags", "origin", branch)
    latest = git("show", f"origin/{branch}:VERSION")
    tag = "v" + latest
    try:
        git("-c", "gpg.format=ssh", "-c", f"gpg.ssh.allowedSignersFile={home / 'setup-signers'}", "verify-tag", tag)
    except subprocess.CalledProcessError:
        sys.exit(msg("py.tagUnsigned", tag=tag))
    commit = git("rev-parse", f"{tag}^{{commit}}")
    if commit != git("rev-parse", f"origin/{branch}"):
        sys.exit(msg("py.tagMismatch", tag=tag))
    installed = read_setup(home)["version"]
    if newer(installed, latest) or (latest == installed and commit != here):
        sys.exit(msg("py.tagOlder", tag=tag, installed=installed))
    return commit


def update(home, add, never):
    d = decisions(home)
    branch = git("rev-parse", "--abbrev-ref", "HEAD")
    # A setup installed before signing has no key yet: this update is taken on trust and keeps the key it brings.
    if (home / "setup-signers").exists():
        head = signed_head(home, branch)
        # A rewritten history (no fast-forward) is taken too: the signed tag is what vouches for it.
        if subprocess.run(["git", "-C", str(REPO), "merge", "-q", "--ff-only", head], capture_output=True).returncode:
            git("reset", "-q", "--keep", head)
    else:
        git("pull", "-q", "--ff-only")
    keep, never, later = update_mods(d, json.loads((REPO / "setup" / "mods.json").read_text(encoding="utf-8"))["optional"], add, never)
    arg = lambda xs: ",".join(sorted(xs)) or "-"
    # Same UTF-8 mode as this run: Mod updates reads the output as UTF-8. The new configure.py does the install.
    sys.exit(subprocess.run([sys.executable, "-X", f"utf8={sys.flags.utf8_mode}", str(REPO / "setup" / "configure.py"), "--home", str(home),
                             "--mods", arg(keep), "--never", arg(never), "--later", arg(later), "--no-font"]).returncode)


def update_mods(d, fresh, add, never):
    """The new version's mods: those installed that it still ships, plus --add (new mods of that version included,
    chosen in Volchan's Herd › Updates); other new mods stay offered until Volchan's Herd shows them (--later)."""
    ids_now = {m["id"] for m in fresh}
    return {i for i in d["installed"] if i in ids_now} | (add & ids_now), d["never"] | never, d["later"] - add - never


def outlook_installed():
    """Classic Outlook (the one with COM), as calendar-day tells it: a registry key, no Outlook start."""
    try:
        return subprocess.run(["reg", "query", r"HKCR\Outlook.Application\CLSID"], capture_output=True, timeout=20).returncode == 0
    except (OSError, subprocess.SubprocessError):
        return False


def gh_signed_in():
    try:
        return subprocess.run([which("gh"), "auth", "status"], capture_output=True, timeout=20).returncode == 0
    except (OSError, subprocess.SubprocessError):
        return False


def doctor(home):
    """Prerequisites and their state; "ok" is false when something blocks the setup itself. tools.outlook (Windows
    only): classic Outlook found; gh_auth (only when gh is found): gh is signed in to GitHub. mods[].recommended: pre-checked
    at the welcome ("recommend" in mods.json, nothing missing; the calendar only where it reads a calendar by itself)."""
    tools = {c: which(c) for c in ("git", "herdr-app", "hc", "gh", "az", "devpod", "ssh", "claude")}
    if OS == "windows":
        tools["outlook"] = outlook_installed()
    setup = read_setup(home)
    reads_calendar = OS == "macos" or bool(tools.get("outlook"))
    mods = [{"id": m["id"], "supported": runs_here(m), "installed": (home / "mods" / m["id"]).is_dir(), "missing": missing(m),
             "recommended": bool(m.get("recommend")) and runs_here(m) and not missing(m) and (m["id"] != "calendar-day" or reads_calendar)}
            for m in CATALOGUE["optional"]]
    problems = too_old()
    return {"ok": bool(tools["git"] and tools["herdr-app"] and tools["hc"] and not problems), "problems": problems, "os": OS,
            "python": platform.python_version(), "herdr": herdr_version(), "min_herdr": CATALOGUE.get("min_herdr"), "tools": tools,
            "font": bool(list(font_dir().glob("JetBrainsMonoNerdFont-*.ttf"))), "home": str(home),
            "installed_version": setup and setup.get("version"), "repo_version": VERSION, "mods": mods,
            "agents": agents_found(), "agents_chosen": setup and setup.get("agents"), "main_agent": setup and setup.get("main_agent"),
            **({"gh_auth": gh_signed_in()} if tools["gh"] else {})}


# Every option configure.py takes (Herdr's older versions included): those in VALUED take the next argument.
FLAGS = {"-h", "--help", "--list", "--all", "--update", "--check", "--doctor", "--uninstall", "--restart", "--no-font",
         "--no-backup", "--detach", "--progress"}
VALUED = {"--home", "--lang", "--mods", "--like", "--add", "--remove", "--never", "--later", "--agents", "--main", "--claude-accounts", "--claude-on"}


def bad_arg(argv):
    """The first argument configure.py doesn't take (a typo like --udpate must not run an install), else None."""
    i = 0
    while i < len(argv):
        if argv[i] in VALUED and i + 1 < len(argv):
            i += 2
        elif argv[i] in FLAGS:
            i += 1
        else:
            return argv[i]
    return None


def home_of(argv):
    return Path(argv[argv.index("--home") + 1]).expanduser() if "--home" in argv else \
        Path(os.environ.get("HERDR_APP_HOME") or Path.home() / ".config" / "herdr-app")


def main(argv):
    if "-h" in argv or "--help" in argv:
        print(__doc__)
        return
    mods = available()
    home = home_of(argv)
    set_lang(argv, home)
    if sys.version_info < (3, 9) and "--doctor" not in argv:
        sys.exit(msg("py.pythonOld", have=platform.python_version()))
    if ("--update" in argv or "--check" in argv) and read_setup(home) is None:
        sys.exit(msg("py.notInstalled", home=home))
    if "--list" in argv:
        for m in mods:
            print(f"{m['id']:16} {label(m)}: {label(m, 'desc')}")
        return
    if "--uninstall" in argv:
        return uninstall(home, "--restart" in argv)
    if "--doctor" in argv:
        print(json.dumps(doctor(home), indent=2))
        return
    if "--check" in argv:
        try:
            print(json.dumps(check(home), ensure_ascii=False))
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
            # The repository is public: a failed fetch is GitHub or the network, retried by the caller.
            sys.exit(msg("py.checkFailed"))
        return
    if "--claude-on" in argv:
        return claude_on(home, [a.strip() for a in argv[argv.index("--claude-on") + 1].split(",") if a.strip()])
    agents = None
    accounts = [a.strip() for a in argv[argv.index("--claude-accounts") + 1].split(",") if a.strip()] if "--claude-accounts" in argv else None
    if "--agents" in argv:
        agents = [a.strip() for a in argv[argv.index("--agents") + 1].split(",") if a.strip() and a.strip() != "-"]
        if "--add" not in argv:
            return set_agents(home, agents, argv[argv.index("--main") + 1] if "--main" in argv else None, accounts)
    d = decisions(home)
    add, never, later, gone = ids(argv, "--add"), ids(argv, "--never"), ids(argv, "--later"), ids(argv, "--remove")
    standalone_later = later if "--mods" not in argv and "--update" not in argv else set()
    # With --update, --add may name mods of the new version: the new configure.py checks them.
    unknown = ((set() if "--update" in argv else add) | never | gone | standalone_later | ids(argv, "--mods")) - {m["id"] for m in CATALOGUE["optional"]}
    if unknown:
        sys.exit(msg("py.unknownMods", mods=", ".join(sorted(unknown))))
    if "--update" in argv:
        return update(home, add, never)
    herdr = too_old()
    if herdr:
        sys.exit(herdr[0])
    known = None
    if d and "--mods" not in argv and (never or later) and not add and not gone:
        # Only answers to record: no reinstall.
        path = home / "setup.json"
        setup = json.loads(path.read_text(encoding="utf-8"))
        setup.update(known=sorted(d["known"] | never | later), never=sorted((d["never"] | never) - later), later=sorted((d["later"] | later) - never),
                     skip=sorted(d["skip"]))
        path.write_text(json.dumps(setup, indent=2) + "\n", encoding="utf-8")
        return
    if "--like" in argv:
        # Another machine's selection: its mods this system runs; the others stay undecided, for Herdr to offer.
        keep = like_mods(like_of(argv))
        known = (d["known"] | d["installed"] if d else set()) | keep
        if d:
            never, later = d["never"] - keep, d["later"] - keep
        names = [label(m) for m in CATALOGUE["optional"] if m["id"] in keep]
        print(msg("py.like", machine=Path(argv[argv.index("--like") + 1]).stem, mods=", ".join(names) or msg("py.baseOnly")))
    elif d and "--mods" not in argv and (add or gone):
        # Afterwards: the mods installed now, plus --add, less --remove; --never alone only records the answer.
        keep = after(d, add, gone)
        known, never, later = d["known"] | add | never | later, (d["never"] | never) - add - later, (d["later"] | later) - add - never
    elif "--mods" in argv:
        keep = ids(argv, "--mods")
        if d:
            # An update: the mods decided on so far stay decided. From an older updater (no --later), a mod
            # nobody decided on is left out and offered, not installed.
            if "--later" not in argv:
                keep &= d["known"] | d["installed"]
                never, later = d["never"], d["later"]
            # An older updater offers a renamed mod as new: the answer given under its old id stands.
            later = set(later) - (set(RENAMED.values()) & (d["known"] - d["later"]))
            known = d["known"] | d["installed"] | keep | never | later
    elif "--all" in argv:
        # Every mod this machine can run, but those kept for a few ("all": false) and those it lacks a need of.
        keep = {m["id"] for m in mods if m.get("all", True) and not missing(m)}
    elif d:
        # Run again: the same mods, the same answers.
        keep, known, never, later = d["installed"], d["known"], d["never"], d["later"]
    else:
        # The terminal installs the base: optional mods are left undecided, for Herdr to offer (then --add).
        keep, known = set(add), add | never | later
    # A renamed mod installed under its old id stays installed (an older updater doesn't know the new id).
    moved = renamed_here(home)
    keep, never, later = keep | moved, set(never) - moved, set(later) - moved
    keep &= {m["id"] for m in mods}
    first = read_setup(home) is None
    replaced = install(home, keep, known, never, later, "--no-backup" in argv)
    core_guard(home)
    if "--no-font" not in argv:
        install_font()
    if agents is not None:
        # The setup page's install button: the agents checked there are recorded with the mods.
        set_agents(home, agents, argv[argv.index("--main") + 1] if "--main" in argv else None, accounts)
    setup = read_setup(home)
    if agents is None and uses_claude(setup):
        claude_setup(home, "session-bar" in keep)
    if gone:
        names = [label(m) for m in CATALOGUE["optional"] if m["id"] in gone]
        print(msg("py.removed.one" if len(names) == 1 else "py.removed.other", mods=", ".join(names)))
    else:
        print(msg("py.installed", home=home, mods=", ".join(sorted(keep)) or msg("py.baseOnly")))
        print("\n".join(recap(home, setup, replaced, first)))


def like_of(argv):
    """--like's setup.json (another machine's); unreadable: stops before anything changes."""
    path = Path(argv[argv.index("--like") + 1]).expanduser()
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        sys.exit(msg("py.likeUnreadable", path=path))


def like_mods(setup):
    """The optional mods another machine's setup.json has ("mods"; written before that field: known less skip), those
    this system runs."""
    mods = setup["mods"] if "mods" in setup else set(setup.get("known", [])) - set(setup.get("skip", []))
    return {RENAMED.get(m, m) for m in mods} & {m["id"] for m in available()}


def after(d, add, gone):
    """The mods an install keeps afterwards: those installed now, plus add, less gone (--remove wins)."""
    return (d["installed"] | add) - gone


def recap(home, setup, replaced, first=True):
    """The end of an install: what is in place (ok), then what was replaced (!). The agents line on a first install only."""
    backup_dir = home.with_name(f"{home.name}.backup-before-volchan-herd")
    lines = [msg("py.recap.backup", path=backup_dir)] if backup_dir.is_dir() else []
    lines.append(msg("py.recap.base"))
    if first:
        found = [AGENTS[a]["name"] for a in setup.get("agents", [])]
        lines.append(msg("py.recap.agents", agents=", ".join(found)) if found else msg("py.agentsNone"))
    if replaced:
        lines.append(msg("py.recap.replaced", files=", ".join(replaced)))
    return lines


def demo():
    set_lang(["--lang", "fr"], Path(os.devnull))
    assert msg("py.backup", path="x") == "Sauvegarde\u00a0: x"
    global OS
    os_was, env_was = OS, {k: os.environ.pop(k, None) for k in ("LC_ALL", "LC_MESSAGES", "LANG")}
    OS = "linux"
    for value, want in (("C", "en"), ("", "en"), ("fr_FR.UTF-8", "fr"), ("de_DE", "en"), ("POSIX", "en")):
        os.environ["LANG"] = value
        assert system_lang() == want, (value, system_lang())
    OS = os_was
    for k, v in env_was.items():
        os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
    # The end of a first install: what is in place, then what was replaced.
    with tempfile.TemporaryDirectory() as t:
        me = Path(t) / "home" / "me" / ".config" / "herdr-app"
        me.with_name("herdr-app.backup-before-volchan-herd").mkdir(parents=True)
        got = recap(me, {"agents": ["claude", "codex"]}, ["AGENTS.md", "keys.json"])
        want = [f"ok  Config d'avant le setup sauvegardée\u00a0: {me}.backup-before-volchan-herd", "ok  Herdr, police, disposition islands",
                f"ok  Agents trouvés et réglés\u00a0: {AGENTS['claude']['name']}, {AGENTS['codex']['name']}", "!   AGENTS.md, keys.json remplacés (les anciens sont dans la sauvegarde)"]
        assert got == want, got
    assert recap(Path("/home/me/.config/herdr-app"), {"agents": ["claude"]}, [], first=False) == ["ok  Herdr, police, disposition islands"]
    # A failed check blames GitHub not answering, never a private repository.
    assert msg("py.checkFailed") == "GitHub ne répond pas\u00a0: nouvel essai dans 2 min"
    assert not any("py.repoDenied" in json.loads((REPO / "setup" / "i18n" / f"{lang}.json").read_text(encoding="utf-8")) for lang in ("fr", "en"))
    # The doctor tells classic Outlook only on Windows, and gh's sign-in only when gh is there.
    global outlook_installed, gh_signed_in, which, font_dir, agents_found
    saved = OS, outlook_installed, gh_signed_in, which, font_dir
    outlook_installed, gh_signed_in = (lambda: True), (lambda: False)
    with tempfile.TemporaryDirectory() as t:
        for os_name in ("windows", "macos", "linux"):
            OS = os_name
            for gh in (None, "/usr/bin/gh"):
                which = lambda c, gh=gh: gh if c == "gh" else None
                font_dir = lambda: Path(t)
                doc = doctor(Path(t) / "home" / "me")
                assert ("outlook" in doc["tools"]) == (os_name == "windows") and doc["tools"].get("outlook", True), doc["tools"]
                assert doc.get("gh_auth", "absent") == (False if gh else "absent"), doc.get("gh_auth")
                # Pre-checked at the welcome: recommended and nothing missing; the calendar where it reads one by itself.
                rec = {m["id"] for m in doc["mods"] if m["recommended"]}
                assert {"filetree", "revive"} <= rec and not rec & {"timesheet", "session-bar", "port-forward"}, rec
                assert ("pull-requests" in rec) == bool(gh) and ("calendar-day" in rec) == (os_name != "linux"), (os_name, rec)
        OS, outlook_installed = "windows", (lambda: False)
        assert not any(m["recommended"] for m in doctor(Path(t) / "home" / "me")["mods"] if m["id"] == "calendar-day")
    OS, outlook_installed, gh_signed_in, which, font_dir = saved
    tree = {"id": "root", "type": "row", "children": [
        {"id": "a", "type": "block"},
        {"id": "s", "type": "stack", "active": "x", "children": [{"id": "x", "type": "block"}, {"id": "y", "type": "block"}]},
        {"id": "c", "type": "column", "children": [{"id": "z", "type": "block"}]}]}
    base = b"a\nb\nc\nd\ne\n"
    assert merge3(b"A\nb\nc\nd\ne\n", base, b"a\nb\nc\nd\nE\n") == (b"A\nb\nc\nd\nE\n", 0)
    assert merge3(b"a\r\nX\r\nc\r\nd\r\ne\r\n", base, b"a\nY\nc\nd\ne\n")[1] == 1
    ps = core_tasks_ps(Path("/x/o'k/g.ps1"), "PC\\o'k").splitlines()
    assert ps[1] == "$u = 'PC\\o''k'" and ps[6].endswith("""-File "/x/o''k/g.ps1" -Start')) | Out-Null"""), ps
    # The elevated task runs Windows' own programs and an inline command only: no file of the home.
    assert "-RunLevel Highest" in ps[5] and f"-EncodedCommand {enc(CORE_GUARD_PS)}')" in ps[5] and "g.ps1" not in ps[5], ps
    assert base64.b64decode(enc(CORE_GUARD_PS)).decode("utf-16-le") == CORE_GUARD_PS and "hc server" not in CORE_GUARD_PS
    assert newer("2026.12.11.2", "2026.12.11.1") and not newer("2026.12.9.1", "2026.12.11.1")
    blk = lambda i, **kw: {"id": i, "type": "block", "content": {"mod": i}, **kw}
    mine = {"id": "root", "type": "row", "gap": 4, "children": [
        {"id": "l", "type": "column", "children": [blk("p", size={"px": 50}), blk("a"), blk("gone")]},
        {"id": "r", "type": "column", "children": [blk("b"), blk("own")]}]}
    shipped = {"id": "root", "type": "row", "gap": 8, "children": [
        {"id": "l", "type": "column", "children": [blk("p", size={"px": 90}, color="x")]},
        {"id": "r", "type": "column", "children": [blk("a"), blk("new"), blk("b")]}]}
    got = merge(mine, shipped, lambda m: m == "own")
    cols = {c["id"]: [k["id"] for k in c["children"]] for c in got["children"]}
    # Kept where the person put it (a on the left), new one after its setup neighbour, gone mod dropped.
    assert cols == {"l": ["p", "a", "new"], "r": ["b", "own"]}, cols
    p = got["children"][0]["children"][0]
    assert got["gap"] == 8 and p["size"] == {"px": 50} and p["color"] == "x"
    assert merge({"id": "other"}, shipped, bool) == shipped
    # The wallpaper is the person's once their layout has one; the setup's when it has none; other root keys stay the setup's.
    pic = {"image": "backgrounds/bg-own.jpg", "fit": "contain"}
    ship_bg = {**shipped, "background": {"image": "backgrounds/bg-setup.png", "fit": "cover"}}
    got = merge({**mine, "background": pic}, ship_bg, bool)
    assert got["background"] == pic and got["gap"] == 8, got
    assert merge({**mine, "background": "canvas"}, ship_bg, bool)["background"] == "canvas"
    assert merge(mine, ship_bg, bool)["background"] == ship_bg["background"]
    assert merge({"id": "other", "background": pic}, ship_bg, bool) == {**ship_bg, "background": pic}
    assert "background" not in merge({**mine, "children": [{**mine["children"][0], "background": "x"}]}, shipped, bool)["children"][0]
    # An update never moves a block the person has. The setup wraps r in a new column: r stays where it is, at its
    # size, and the new column comes with its new block only.
    wrapped = {"id": "root", "type": "row", "children": [shipped["children"][0],
        {"id": "w", "type": "column", "size": {"px": 300}, "children": [blk("top"), {"id": "r", "type": "column", "size": {"weight": 1}, "children": [blk("b")]}]}]}
    mine2 = {"id": "root", "type": "row", "children": [{"id": "l", "type": "column", "children": [blk("p")]},
        {"id": "r", "type": "column", "size": {"px": 300}, "children": [blk("own"), blk("b"), blk("old")]}]}
    got = merge(mine2, wrapped, lambda m: m == "own")
    assert [k["id"] for k in got["children"]] == ["l", "w", "r"] and [k["id"] for k in got["children"][1]["children"]] == ["top"], got
    assert got["children"][2]["size"] == {"px": 300} and [k["id"] for k in got["children"][2]["children"]] == ["own", "b"]
    # A container the setup dropped keeps the person's blocks in it, at their size.
    assert merge({"id": "root", "type": "row", "children": [{"id": "m", "type": "row", "children": [blk("b", size={"px": 9})]}]},
                 {"id": "root", "type": "row", "children": [blk("b", size={"weight": 1})]}, bool)["children"] == [
                     {"id": "m", "type": "row", "children": [blk("b", size={"px": 9})]}]
    # A new column holding only blocks the person has stays out; one with a new block brings that block only.
    got = merge({"id": "root", "type": "row", "children": [blk("x")]},
                {"id": "root", "type": "row", "children": [{"id": "c", "type": "column", "children": [blk("x")]}]}, bool)
    assert got["children"] == [blk("x")], got
    got = merge({"id": "root", "type": "row", "children": [blk("x"), blk("z")]},
                {"id": "root", "type": "row", "children": [{"id": "c", "type": "column", "children": [blk("z"), blk("y"), blk("x")]}]}, bool)
    assert [k["id"] for k in got["children"]] == ["c", "x", "z"] and [k["id"] for k in got["children"][0]["children"]] == ["y"], got
    log = "# Changelog\n\n## 2026.12.12.1\n- b\n\n## 2026.12.11.1\n- a\n"
    assert changes(log, "2026.12.11.1") == [{"version": "2026.12.12.1", "notes": ["b"]}]
    d = {"known": {"a", "b", "c"}, "installed": {"a"}, "never": {"c"}, "later": {"b"}}
    cat = [{"id": i} for i in "abcde"]
    assert [m["id"] for m in offers(cat, d)] == ["d", "e"]  # d, e never shown; a installed, b seen, c refused
    out = prune(tree, {"x", "z"})
    assert [k["id"] for k in out["children"]] == ["a", "s"] and out["children"][1]["active"] == "y"
    global CACHE
    with tempfile.TemporaryDirectory() as t:
        t = Path(t)
        # Backups: the config from before the setup stays whatever the number of runs; dated ones rotate.
        home = t / "herdr-app"
        home.mkdir()
        (home / "settings.json").write_text("{}")
        for i in range(BACKUPS_KEPT + 2):
            backup(home)
            (home / "setup.json").write_text("{}")
        names = sorted(p.name for p in t.iterdir() if ".backup-" in p.name)
        assert "herdr-app.backup-before-volchan-herd" in names and len(names) == BACKUPS_KEPT + 1, names
        assert not (t / "herdr-app.backup-before-volchan-herd" / "setup.json").exists()
        # A first backup kept under its older name stays the first one: no second "before" copy.
        os.rename(t / "herdr-app.backup-before-volchan-herd", t / "herdr-app.backup-avant-setup")
        (home / "setup.json").unlink()
        backup(home)
        assert not (t / "herdr-app.backup-before-volchan-herd").exists()
        # temps -> timesheet: folder with its config, layout block and saved size, answers.
        (home / "mods/temps").mkdir(parents=True)
        (home / "mods/temps/config.json").write_text("{}")
        (home / "layouts/.state").mkdir(parents=True)
        lay = {"id": "root", "type": "row", "children": [{"id": "s", "type": "stack", "active": "temps", "children": [
            {"id": "temps", "type": "block", "content": {"mod": "temps"}, "size": {"px": 88}}]}]}
        (home / "layouts/islands.json").write_text(json.dumps(lay))
        (home / "layouts/.state/islands.json").write_text(json.dumps({"nodes": {"temps": {"size": {"px": 213}}}, "file": lay}))
        (home / "setup.json").write_text(json.dumps({"known": ["temps", "git-graph"], "skip": [], "never": [], "later": []}))
        assert decisions(home)["installed"] >= {"timesheet"} and "timesheet" in decisions(home)["known"]
        migrate(home)
        assert (home / "mods/timesheet/config.json").exists() and not (home / "mods/temps").exists()
        got = json.loads((home / "layouts/islands.json").read_text())["children"][0]
        assert got["active"] == "timesheet" and got["children"][0]["id"] == "timesheet" and got["children"][0]["content"]["mod"] == "timesheet", got
        assert json.loads((home / "layouts/.state/islands.json").read_text())["nodes"] == {"timesheet": {"size": {"px": 213}}}
        assert ids(["--mods", "temps,x"], "--mods") == {"timesheet", "x"}
        # docker -> containers (a base mod): its folder with the person's own files, the old folder gone.
        (home / "mods/docker").mkdir()
        (home / "mods/docker/main.js").write_text("old")
        (home / "mods/docker/notes.txt").write_text("mine")
        assert "containers" not in renamed_here(home)
        migrate(home)
        assert (home / "mods/containers/notes.txt").read_text() == "mine" and not (home / "mods/docker").exists()
        assert ids(["--mods", "docker"], "--mods") == {"containers"}
        # An origin comes back byte for byte (CRLF, binary), a file entry under its own name.
        up = t / "up"
        files = {"m/x/a.txt": b"one\r\ntwo\n", "m/x/d/b.png": bytes(range(256)), "lay/islands.json": b"{}\n"}
        for f, data in files.items():
            (up / f).parent.mkdir(parents=True, exist_ok=True)
            (up / f).write_bytes(data)
        g = lambda *a: subprocess.run(["git", "-C", str(up), "-c", "user.name=t", "-c", "user.email=t", "-c", "commit.gpgsign=false", *a],
                                      capture_output=True, check=True, text=True).stdout.strip()
        g("init", "-q")
        g("-c", "core.autocrlf=false", "add", "-A")
        g("commit", "-q", "-m", "x")
        base, CACHE = g("rev-parse", "HEAD"), t / "cache"
        origin("x", {"repo": str(up), "cache": "up", "path": "m/x", "base": base}, t / "o")
        origin("layout:islands", {"repo": str(up), "cache": "up", "path": "lay/islands.json", "base": base}, t / "o")
        got = {p.relative_to(t / "o").as_posix(): p.read_bytes() for p in (t / "o").rglob("*") if p.is_file()}
        assert got == {"a.txt": files["m/x/a.txt"], "d/b.png": files["m/x/d/b.png"], "islands.json": b"{}\n"}, got
        # Agents: found on the PATH, chosen ones recorded with the main one; Claude Code's bits only when it is chosen.
        bins = t / "bins"
        bins.mkdir()
        for b in ("codex", "cursor-agent"):
            (bins / b).write_text("#!/bin/sh\n")
            (bins / b).chmod(0o755)
        saved = {k: os.environ[k] for k in ("PATH", "HOME")}
        os.environ.update(PATH=str(bins), HOME=str(t))
        try:
            assert agents_found() == ["codex", "cursor"], agents_found()
            write_setup(home, {"version": "1", "lang": "fr"})
            set_agents(home, ["codex", "cursor"], "cursor")
            got = read_setup(home)
            assert got["agents"] == ["codex", "cursor"] and got["main_agent"] == "cursor" and got["agents_found"] == ["codex", "cursor"], got
            set_agents(home, ["codex"], None)
            assert read_setup(home)["main_agent"] == "codex" and not uses_claude(read_setup(home)) and uses_claude({})
            try:
                set_agents(home, ["codex"], "claude")
                raise AssertionError("a main agent outside the chosen ones must be refused")
            except SystemExit:
                pass
        finally:
            os.environ.update(saved)
        # Claude Code's accounts: ~/.claude, ~/.claude-work (its .claude.json), and the folders a zsh hook by folder, fish,
        # a PowerShell profile and programs.json set. The hook and the plugin go into each, under its own account (the
        # default one with CLAUDE_CONFIG_DIR unset), out of one left out in Volchan's Herd, then out of all.
        H, cbin = t / "claude-home", t / "claude-bin"
        for d in (".claude", ".claude-work", ".claude-old", "hooked", "fish", "ps", "prog", ".config/fish", "Documents/PowerShell", "app/bin", "app/mods/session-bar"):
            (H / d).mkdir(parents=True)
        app, log = H / "app", t / "claude.log"
        (H / ".claude-work/.claude.json").write_text("{}")
        (H / ".claude/settings.json").write_text('{"model": "opus"}')
        (H / ".claude/CLAUDE.md").write_text("# Mine\n")
        (H / "hooked/CLAUDE.md").write_text("- Do not set PLANNOTATOR_PORT\n")
        (H / ".zshrc").write_text('# export CLAUDE_CONFIG_DIR=/commented\nclaude_account() {\n  case "$PWD" in\n    "$HOME"/perso*) unset CLAUDE_CONFIG_DIR ;;\n'
                                  '    *) export CLAUDE_CONFIG_DIR="$HOME/hooked" ;;\n  esac\n  echo "${CLAUDE_CONFIG_DIR:-none}" $CLAUDE_CONFIG_DIR\n}\n'
                                  "alias c2='CLAUDE_CONFIG_DIR=~/.claude/ claude'\nalias c3='CLAUDE_CONFIG_DIR=$HOME/gone claude'\nalias c4='CLAUDE_CONFIG_DIR=$X/y claude'\n")
        (H / ".config/fish/config.fish").write_text("set -gx CLAUDE_CONFIG_DIR ~/fish\nset -e CLAUDE_CONFIG_DIR\n")
        (H / "Documents/PowerShell/Microsoft.PowerShell_profile.ps1").write_text('$env:CLAUDE_CONFIG_DIR = "$env:USERPROFILE/ps"\nRemove-Item Env:CLAUDE_CONFIG_DIR -ErrorAction SilentlyContinue\n')
        (app / "programs.json").write_text(json.dumps({"programs": {"claude-prog": {"run": ["env", f"CLAUDE_CONFIG_DIR={H}/prog", "claude"]}}}))
        (app / "bin/herdr-open-url").write_text("")
        cbin.mkdir()
        (cbin / "claude").write_text(f'#!/bin/sh\nprintf "%s %s\\n" "${{CLAUDE_CONFIG_DIR-default}}" "$*" >> "{log}"\n')
        (cbin / "node").write_text("#!/bin/sh\n")
        (cbin / "plannotator").write_text("#!/bin/sh\n")
        for b in ("claude", "node", "plannotator"):
            (cbin / b).chmod(0o755)
        saved = {k: os.environ.get(k) for k in ("PATH", "HOME", "CLAUDE_CONFIG_DIR")}
        os.environ.update(PATH=f"{cbin}{os.pathsep}/usr/bin{os.pathsep}/bin", HOME=str(H), CLAUDE_CONFIG_DIR="/from/the/profile")
        try:
            dirs = [H / d for d in (".claude", ".claude-work", "hooked", "fish", "ps", "prog")]
            assert claude_dirs(app) == dirs, claude_dirs(app)
            hooked = lambda d: OPEN_HOOK_MATCHER in (d / "settings.json").read_text() if (d / "settings.json").exists() else False
            calls = lambda: log.read_text().splitlines() if log.exists() else []
            write_setup(app, {"version": "1", "lang": "fr"})
            set_agents(app, ["claude"], None)
            assert all(hooked(d) for d in dirs) and json.loads((H / ".claude/settings.json").read_text())["model"] == "opus"
            browser_env = lambda d: json.loads((d / "settings.json").read_text()).get("env", {}).get("BROWSER")
            assert all(browser_env(d) == (None if os.name == "nt" else str(app / "bin/herdr-open-url")) for d in dirs), [browser_env(d) for d in dirs]
            assert {c.split(" ")[0] for c in calls() if c.endswith("install session-bar@herdr-setup")} == {"default", *map(str, dirs[1:])}, calls()
            port_env = lambda d: json.loads((d / "settings.json").read_text()).get("env", {}).get("PLANNOTATOR_PORT")
            rules = lambda d: (d / "CLAUDE.md").read_text().splitlines().count(PLANNOTATOR_RULE) if (d / "CLAUDE.md").exists() else 0
            assert all(port_env(d) == "0" for d in dirs), [port_env(d) for d in dirs]
            assert [rules(d) for d in dirs] == [1, 1, 0, 1, 1, 1], [rules(d) for d in dirs]
            assert (H / ".claude/CLAUDE.md").read_text() == "# Mine\n\n" + PLANNOTATOR_RULE + "\n"
            assert (H / "hooked/CLAUDE.md").read_text() == "- Do not set PLANNOTATOR_PORT\n", "an edited line stays as it is"
            set_agents(app, ["claude"], None)
            assert [rules(d) for d in dirs] == [1, 1, 0, 1, 1, 1], "added once"
            log.unlink()
            set_agents(app, ["claude"], None, [str(d) for d in dirs if d.name != ".claude-work"])
            assert not (H / ".claude-work/CLAUDE.md").exists(), "a file the setup made goes with its line"
            assert read_setup(app)["claude_accounts_off"] == [str(H / ".claude-work")]
            assert not hooked(H / ".claude-work") and all(hooked(d) for d in dirs if d.name != ".claude-work")
            assert f"{H / '.claude-work'} plugin uninstall session-bar@herdr-setup" in calls() and f"{H / '.claude-work'} plugin install session-bar@herdr-setup" not in calls()
            log.unlink()
            unclaude(app)
            assert not any(hooked(d) for d in dirs) and json.loads((H / ".claude/settings.json").read_text())["model"] == "opus"
            assert not any(browser_env(d) for d in dirs if (d / "settings.json").exists())
            assert (H / ".claude/CLAUDE.md").read_text() == "# Mine\n" and (H / "hooked/CLAUDE.md").read_text() == "- Do not set PLANNOTATOR_PORT\n"
            assert not any((d / "CLAUDE.md").exists() for d in dirs if d.name not in (".claude", "hooked"))
            assert {c.split(" ")[0] for c in calls() if c.endswith("uninstall session-bar@herdr-setup")} == {"default", *map(str, dirs[1:])}, calls()
            # Rules by folder: an account a rule uses (no .claude.json yet) is one of them, never left out by
            # --claude-accounts; --claude-on puts the setup in it; the marked line goes at --uninstall, other lines stay.
            acme = H / "work/acme"
            acme.mkdir(parents=True)
            (H / CLAUDE_RULES).parent.mkdir(parents=True)
            (H / CLAUDE_RULES).write_text(json.dumps({"default": "", "rules": [{"folder": str(H / "code/acme"), "dir": str(acme)}, {"folder": "/x", "dir": str(H / "gone")}]}))
            assert rule_dirs() == [H / ".claude", acme] and claude_dirs(app)[-1] == acme, claude_dirs(app)
            set_agents(app, ["claude"], None, [str(H / ".claude")])
            off = read_setup(app)["claude_accounts_off"]
            assert str(acme) not in off and str(H / ".claude-work") in off, off
            (H / "work/later").mkdir()
            setup = read_setup(app)
            write_setup(app, {**setup, "claude_accounts_off": [*off, str(H / "work/later")]})
            log.unlink()
            claude_on(app, [str(H / "work/later")])
            assert hooked(H / "work/later") and str(H / "work/later") not in read_setup(app)["claude_accounts_off"]
            assert f"{H / 'work/later'} plugin install session-bar@herdr-setup" in calls(), calls()
            hook = f'[ -f "$HOME/.local/state/herdr/claude-accounts.sh" ] && . "$HOME/.local/state/herdr/claude-accounts.sh" {CLAUDE_HOOK_MARK}'
            (H / ".zshenv").write_text(hook + "\n")
            (H / ".bashrc").write_text(hook + "\nexport A=1\n")
            unhook_rules()
            assert not (H / ".zshenv").exists() and (H / ".bashrc").read_text() == "export A=1\n"
            assert bad_arg(["--claude-on", "/a,/b"]) is None
        finally:
            for k, v in saved.items():
                os.environ.pop(k, None) if v is None else os.environ.update({k: v})
        # A first install into an empty home leaves an empty first backup (--uninstall has something to put back);
        # two runs in the same second get two names.
        backup(t / "empty")
        assert (t / "empty.backup-before-volchan-herd").is_dir()
        # Uninstall without a first backup (deleted): the config moves aside whole, nothing deleted, home left empty.
        me = t / "home" / "me-old" / ".config" / "herdr-app"
        (me / "mods" / "x").mkdir(parents=True)
        (me / "setup.json").write_text("{}")
        (me / "mods" / "x" / "main.js").write_text("x")
        out = set_aside(me, None)
        assert out.name.startswith("herdr-app.removed-") and not any(me.iterdir())
        assert (out / "setup.json").read_text() == "{}" and (out / "mods" / "x" / "main.js").read_text() == "x"
        assert msg("py.resetDefaults", path="/home/me/x").count("/home/me/x") == 1
        gone = stamped(home, "removed")
        gone.mkdir()
        assert stamped(home, "removed") != gone
        assert bad_arg(["--udpate"]) == "--udpate" and bad_arg(["--mods", "a", "--home"]) == "--home" and bad_arg(["x"]) == "x"
        assert bad_arg(["--update", "--add", "a", "--home", "/h", "--lang", "en", "--no-font"]) is None
        # --update --add: a mod new with that version, chosen in Volchan's Herd › Updates, is installed with it; a mod
        # the version no longer ships goes; the other new mods stay offered.
        d = {"installed": {"git-graph", "old-mod"}, "never": {"docker"}, "later": {"calendar-day"}}
        keep, nv, lt = update_mods(d, [{"id": "git-graph"}, {"id": "port-forward"}, {"id": "calendar-day"}, {"id": "docker"}], {"port-forward"}, set())
        assert keep == {"git-graph", "port-forward"} and nv == {"docker"} and lt == {"calendar-day"}, (keep, nv, lt)
        assert update_mods(d, [{"id": "git-graph"}], {"calendar-day"}, set())[2] == set()
        assert bad_arg(["--remove", "git-graph", "--progress", "--detach"]) is None
        assert missing({"needs": [["no-such-cmd-x"], ["no-such-cmd-y", "sh"]]}) == ["no-such-cmd-x"]
        # --like: build-box's mods this Linux runs (devpod-controls is macOS only), under their new ids, and its language;
        # a setup.json from before "mods": known less skip.
        os_was, OS = OS, "linux"
        box = t / "build-box.json"
        box.write_text(json.dumps({"lang": "en", "mods": ["devpod-controls", "git-graph", "stats-panel"], "agents": ["codex"]}))
        assert like_mods(like_of(["--like", str(box)])) == {"git-graph", "stats-panel"}
        assert like_mods({"known": ["temps", "filetree", "git-graph"], "skip": ["filetree"]}) == {"git-graph"}
        OS = "macos"
        assert like_mods({"known": ["temps"], "skip": []}) == {"timesheet"}
        OS = os_was
        set_lang(["--like", str(box)], t / "nowhere")
        assert LANG == "en" and msg("py.like", machine="build-box", mods="Git graph") == "Same selection as build-box: Git graph"
        set_lang(["--lang", "fr", "--like", str(box)], t / "nowhere")
        assert LANG == "fr" and msg("py.like", machine="build-box", mods="x") == "Même sélection que sur build-box\u00a0: x"
        assert bad_arg(["--like", str(box), "--lang", "en"]) is None and bad_arg(["--like"]) == "--like"
        # Updates against a repository of tags: v1 shipped timesheet (new name) and docker (old name) files.
        global REPO
        repo, saved_repo = t / "repo", REPO
        v1 = {"mods/timesheet/x": b"a\nb\nc\nd\ne\n", "mods/timesheet/gone": b"g\n", "mods/timesheet/kept": b"k\n", "bin/old": b"o\n",
              "mods/docker/z": b"z\n"}
        for rel, data in v1.items():
            (repo / "home" / rel).parent.mkdir(parents=True, exist_ok=True)
            (repo / "home" / rel).write_bytes(data)
        for a in (["init", "-q"], ["add", "-A"], ["commit", "-q", "-m", "v1"], ["tag", "v1"]):
            subprocess.run(["git", "-C", str(repo), "-c", "user.name=t", "-c", "user.email=t", "-c", "commit.gpgsign=false", "-c", "tag.gpgsign=false", *a],
                           capture_output=True, check=True)
        REPO = repo
        try:
            read = shipped_at("v1", t / "w")
            assert read("mods/timesheet/x") == v1["mods/timesheet/x"] and read("mods/containers/z") == b"z\n" and read("mods/timesheet/no") is None
            h, src = t / "h", t / "src"
            for rel, data in {**v1, "mods/timesheet/x": b"A\nb\nc\nd\ne\n", "mods/timesheet/kept": b"mine\n", "setup-signers": b"",
                              "setup.json": b'{"version": "1", "lang": "fr"}',
                              "settings.json": b'{"worktrees": {"directory": "~/code/worktrees"}, "zoom": 1.0}'}.items():
                (h / rel).parent.mkdir(parents=True, exist_ok=True)
                (h / rel).write_bytes(data)
            for rel, data in {"mods/timesheet/x": b"a\nb\nc\nd\nE\n", "mods/timesheet/new": b"n\n", "keys.windows-linux.json": b"{}",
                              "layouts/islands.json": b'{"id": "root", "type": "row", "children": []}'}.items():
                (src / rel).parent.mkdir(parents=True, exist_ok=True)
                (src / rel).write_bytes(data)
            install_from(src, h, {"timesheet"}, None, (), (), no_backup=True)
            # setup.json lists the optional mods installed, for --like and the welcome of another machine.
            assert read_setup(h)["mods"] == ["timesheet"], read_setup(h)
            # The person's edit merged with the new version; files the new version dropped go when untouched, stay when edited.
            assert (h / "mods/timesheet/x").read_bytes() == b"A\nb\nc\nd\nE\n" and (h / "mods/timesheet/kept").read_bytes() == b"mine\n"
            assert not (h / "mods/timesheet/gone").exists() and not (h / "bin").exists()
            assert json.loads((h / "settings.json").read_text()) == {"zoom": 1.0}
            files = read_setup(h)["files"]
            assert set(files) == {"mods/timesheet/x", "mods/timesheet/new", "keys.windows-linux.json"} and files["mods/timesheet/x"] == digest(b"a\nb\nc\nd\nE\n")
            # --update never moves the person's blocks: their order and size stay, a new block comes after its setup neighbour.
            col = lambda *ids: {"id": "root", "type": "row", "children": [{"id": "c", "type": "column", "children": [
                {"id": i, "type": "block", "content": {"mod": i}, "size": {"px": len(i) * 10}} for i in ids]}]}
            mine = col("bb", "a")
            mine["children"][0]["size"], mine["children"][0]["children"][1]["size"] = {"px": 7}, {"px": 99}
            (h / "layouts/islands.json").write_text(json.dumps(mine))
            (src / "layouts/islands.json").write_text(json.dumps(col("a", "nnn", "bb")))
            install_from(src, h, {"timesheet"}, None, (), (), no_backup=True)
            c = json.loads((h / "layouts/islands.json").read_text())["children"][0]
            assert [(k["id"], k["size"]["px"]) for k in c["children"]] == [("bb", 20), ("a", 99), ("nnn", 30)] and c["size"] == {"px": 7}, c
            # The next version drops new: setup.json's list says it was shipped.
            remove(src / "mods/timesheet/new")
            install_from(src, h, {"timesheet"}, None, (), (), no_backup=True)
            assert not (h / "mods/timesheet/new").exists() and (h / "mods/timesheet/kept").exists()
            # --remove: the mod's folder and blocks go, data/ stays (the calendar's helper too), its config.json waits in
            # data/removed-mods and comes back with it.
            assert after({"installed": {"filetree", "git-graph"}}, set(), {"git-graph"}) == {"filetree"}
            assert after({"installed": {"filetree"}}, {"git-graph"}, {"filetree"}) == {"git-graph"}
            (h / "mods/timesheet/config.json").write_text('{"me": 1}')
            (h / "data/calendar").mkdir(parents=True)
            (h / "data/calendar/today").write_bytes(b"t")
            install_from(src, h, set(), None, (), (), no_backup=True)
            assert not (h / "mods/timesheet").exists() and (h / "data/calendar/today").exists()
            assert (h / REMOVED_KEPT / "timesheet/config.json").read_text() == '{"me": 1}'
            install_from(src, h, {"timesheet"}, None, (), (), no_backup=True)
            assert (h / "mods/timesheet/config.json").read_text() == '{"me": 1}' and not (h / REMOVED_KEPT / "timesheet").exists()
            # An update marks the welcome done (an existing install never sees it) and applies no agent by itself.
            assert read_setup(h)["welcomed"] is True and "agents" not in read_setup(h), read_setup(h)
            # A first install applies the agents found, Claude Code as the main one, and leaves the welcome to show once.
            found_was, agents_found = agents_found, (lambda: ["codex", "claude"])
            try:
                me, fresh = t / "home" / "me" / ".config" / "herdr-app", t / "home" / "me2" / ".config" / "herdr-app"
                for d in (me, fresh):
                    d.mkdir(parents=True)
                    (d / "setup-signers").write_bytes(b"")
                install_from(src, me, set(), None, (), (), no_backup=True)
                got = read_setup(me)
                assert got["agents"] == ["codex", "claude"] and got["main_agent"] == "claude" and "welcomed" not in got, got
                # The clone's address, for Volchan's Herd's git clone command when the clone is gone (none outside git).
                assert got.get("repo", "") == origin_url() and not origin_url().startswith("git@"), got
                install_from(src, me, set(), None, (), (), no_backup=True)
                assert read_setup(me)["welcomed"] is True and read_setup(me)["agents"] == ["codex", "claude"], read_setup(me)
                agents_found = lambda: []
                install_from(src, fresh, set(), None, (), (), no_backup=True)
                assert "agents" not in read_setup(fresh) and uses_claude(read_setup(fresh))
            finally:
                agents_found = found_was
        finally:
            REPO = saved_repo


def run(argv):
    """main with --detach (start again in the background and return at once: Herdr reloading can't stop it) and
    --progress (state, step, mod and error in home/.setup-run.json, for Herdr to follow)."""
    global PROGRESS
    bad = bad_arg(argv)
    if bad is not None:
        known = argv[:-1] if bad in VALUED else argv
        set_lang(known, home_of(known))
        sys.exit(msg("py.argValue" if bad in VALUED else "py.badArg", arg=bad))
    if "--detach" in argv:
        rest = [a for a in argv if a != "--detach"]
        # A hidden console (not none): with DETACHED_PROCESS every git it runs would open its own window.
        flags = 0x08000000 | 0x00000200 if os.name == "nt" else 0  # CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP
        subprocess.Popen([sys.executable, "-X", "utf8", str(Path(__file__).resolve()), *rest], stdin=subprocess.DEVNULL,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=flags, start_new_session=os.name != "nt")
        return
    if "--progress" in argv:
        PROGRESS = home_of(argv) / ".setup-run.json"
        PROGRESS.write_text(json.dumps({"mods": sorted(ids(argv, "--add")), "remove": sorted(ids(argv, "--remove")), "state": "running", "step": "start", "started": time.time(), "at": time.time()}), encoding="utf-8")
    try:
        main([a for a in argv if a != "--progress"])
    except SystemExit as e:
        if e.code not in (None, 0):
            progress(state="failed", error=str(e.code) if not isinstance(e.code, int) else f"exit {e.code}")
        raise
    except BaseException as e:
        progress(state="failed", error=str(e) or type(e).__name__)
        raise
    progress(state="done", step="done", current=None)


if __name__ == "__main__":
    demo() if sys.argv[1:] == ["--demo"] else run(sys.argv[1:])
