#!/usr/bin/env python3
"""Copies this Herdr setup into the Herdr home, with the mods you pick.

configure.py                 asks which optional mods to keep
configure.py --all           keeps every mod this system can run
configure.py --mods a,b      keeps only these optional mods (ids from --list)
configure.py --list          lists the optional mods
configure.py --check         fetches the repository, prints {"current", "latest", "notes", "offer", "available"} as JSON
configure.py --update [--add a,b] [--never c]
                             pulls the repository and reinstalls the same mods, plus --add; new mods not in
                             --add or --never are offered again next time ("later")
configure.py --add a,b       installs these mods of the current version afterwards
configure.py --never a,b     stops offering these mods (--add still installs them)
configure.py --later a,b     offers these mods again at the next version, no reinstall
configure.py --doctor        prints as JSON what is installed and what each mod still needs (for agents)
Also: --home <dir> (default: $HERDR_APP_HOME or ~/.config/herdr-app), --no-font.

The current home is copied to <home>.backup-<date> first. Files of yours the setup does not ship
(mods/*/config.json, data/, state) stay.
"""
import io
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import time
import urllib.request
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
SOURCE = REPO / "home"
CATALOGUE = json.loads((REPO / "setup" / "mods.json").read_text(encoding="utf-8"))
OS = {"Darwin": "macos", "Windows": "windows"}.get(platform.system(), "linux")
VERSION = (REPO / "VERSION").read_text().strip() if (REPO / "VERSION").exists() else "0"
FONT_URL = "https://github.com/ryanoasis/nerd-fonts/releases/latest/download/JetBrainsMono.zip"


def available():
    return [m for m in CATALOGUE["optional"] if OS in m.get("os", [OS])]


def ask(mods):
    keep = {m["id"] for m in mods}
    while True:
        print("\nMods optionnels (numéro pour cocher ou décocher, Entrée pour valider) :")
        for i, m in enumerate(mods, 1):
            print(f"  {i:2}. [{'x' if m['id'] in keep else ' '}] {m['label']}: {m['desc']}")
        answer = input("> ").strip().lower()
        if not answer:
            return keep
        for token in answer.replace(",", " ").split():
            if token == "a":
                keep = {m["id"] for m in mods}
            elif token == "n":
                keep = set()
            elif token.isdigit() and 1 <= int(token) <= len(mods):
                keep ^= {mods[int(token) - 1]["id"]}
            else:
                print(f"  ignoré : {token} (numéro, a = tout, n = rien)")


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
    if path.is_dir():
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


def merge(mine, shipped, keep_mod):
    """The person's layout (where they dragged blocks, their sizes) updated to the setup's: node settings
    from the setup, the setup's new nodes placed after their setup neighbour (taking along the person's
    nodes the setup moved into them, at the setup's size), and blocks the setup no longer has dropped
    unless keep_mod(their mod) (the person's own). A layout whose root changed is the setup's."""
    if mine.get("id") != shipped.get("id"):
        return shipped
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
            ship = theirs[node["id"]][0]
            for k in [k for k in node if k not in MINE and k not in ship]:
                del node[k]
            node.update({k: v for k, v in ship.items() if k not in MINE})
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

        def adopt(n):
            for i, k in enumerate(n.get("children", [])):
                if k.get("id") not in have:
                    adopt(k)
                    continue
                old, owner = have[k["id"]]
                owner["children"].remove(old)
                old.pop("size", None)
                old.update({"size": k["size"]} if "size" in k else {})
                n["children"][i] = old

        adopt(copy)
        into["children"].insert(at, copy)
        have.update({n["id"]: (n, p or into) for n, p in walk(copy) if n.get("id")})

    def unwrap(node):
        # A container the setup dropped gives its children (at the setup's size) to its parent.
        kids = []
        for k in node.get("children", []):
            unwrap(k)
            if "children" in k and not k.get("content") and k.get("id") not in theirs:
                for g in k["children"]:
                    if g.get("id") in theirs:
                        g.pop("size", None)
                        g.update({"size": theirs[g["id"]][0]["size"]} if "size" in theirs[g["id"]][0] else {})
                kids += k["children"]
            else:
                kids.append(k)
        if "children" in node:
            node["children"] = kids

    unwrap(mine)
    return mine


# Files people change on their own machine: shipped on the first install, never overwritten afterwards.
USER_FILES = ["settings.json", "keys.json", "mods/islands-workspace-chrome/settings.json"]
BACKUPS_KEPT = 5


def ids(argv, flag):
    return {x.strip() for x in argv[argv.index(flag) + 1].split(",") if x.strip() and x.strip() != "-"} if flag in argv else set()


def decisions(home):
    """What setup.json remembers: known (every mod the person decided on), skip, never, later, and the mods
    installed now. A setup.json from before "known" existed: the mods installed or left out then."""
    setup = json.loads((home / "setup.json").read_text(encoding="utf-8")) if (home / "setup.json").exists() else None
    if setup is None:
        return None
    installed = {m["id"] for m in CATALOGUE["optional"] if (home / "mods" / m["id"]).is_dir()}
    known = set(setup.get("known") or (set(setup.get("skip", [])) | installed))
    return {"known": known, "skip": set(setup.get("skip", [])), "never": set(setup.get("never", [])),
            "later": set(setup.get("later", [])), "installed": installed}


def offers(catalogue, d):
    """The mods to offer: new ones nobody decided on, and those put off until later; never the refused ones."""
    supported = [m for m in catalogue if OS in m.get("os", [OS])]
    return [m for m in supported if m["id"] not in d["installed"] and m["id"] not in d["never"]
            and (m["id"] not in d["known"] or m["id"] in d["later"])]


def install(home, keep, known=None, never=(), later=()):
    mine = {}
    if home.exists() and any(home.iterdir()):
        backup = home.with_name(f"{home.name}.backup-{time.strftime('%Y%m%d-%H%M%S')}")
        while backup.exists():  # two runs in the same second
            time.sleep(1)
            backup = home.with_name(f"{home.name}.backup-{time.strftime('%Y%m%d-%H%M%S')}")
        shutil.copytree(home, backup, symlinks=True)
        print(f"Sauvegarde : {backup}")
        ours = re.compile(re.escape(home.name) + r"\.backup-\d{8}-\d{6}$")
        for old in sorted(p for p in home.parent.iterdir() if ours.match(p.name))[:-BACKUPS_KEPT]:
            shutil.rmtree(old, ignore_errors=True)
        # Only an update keeps them: a first install over Herdr's own defaults brings the setup's.
        if (home / "setup.json").exists():
            mine = {f: (home / f).read_bytes() for f in USER_FILES if (home / f).is_file()}
    layout = home / "layouts" / f"{CATALOGUE['layout']}.json"
    theirs = json.loads(layout.read_text(encoding="utf-8")) if (home / "setup.json").exists() and layout.is_file() else None
    drop = [m for m in CATALOGUE["optional"] if m["id"] not in keep]
    # Left-out mods are never copied: a running Herdr would load them, then Windows can't delete the folder.
    left_out = {SOURCE / "mods" / m["id"] for m in drop} | {SOURCE / f for m in drop for f in m.get("files", [])}
    shutil.copytree(SOURCE, home, dirs_exist_ok=True, ignore=lambda d, names: [n for n in names if Path(d) / n in left_out])
    for f, data in mine.items():
        (home / f).write_bytes(data)
    for m in drop:
        remove(home / "mods" / m["id"])
        for f in m.get("files", []):
            remove(home / f)
    tree = json.loads(layout.read_text(encoding="utf-8"))
    if theirs:
        # ponytail: a block of a setup mod that the setup dropped goes, even one the person added; keep the last shipped layout if that bites
        tree = merge(theirs, tree, lambda mod: (home / "mods" / mod).is_dir() and not (SOURCE / "mods" / mod).is_dir())
    layout.write_text(json.dumps(prune(tree, {b for m in drop for b in m["blocks"]}), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    for f in (home / "bin").glob("*"):
        f.chmod(0o755)
    if OS == "macos" and (home / "data/calendar/today").exists():
        (home / "data/calendar/today").chmod(0o755)
    skip = sorted(m["id"] for m in CATALOGUE["optional"] if m["id"] not in keep)
    known = sorted(known if known is not None else {m["id"] for m in CATALOGUE["optional"]})
    (home / "setup.json").write_text(json.dumps({"source": str(REPO), "version": VERSION, "skip": skip, "known": known,
                                                 "never": sorted(set(never) - keep), "later": sorted(set(later) - keep)}, indent=2) + "\n", encoding="utf-8")
    # The publisher's key, kept from the first install on: later versions must be signed with it.
    if not (home / "setup-signers").exists():
        shutil.copyfile(REPO / "setup" / "allowed_signers", home / "setup-signers")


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
    print("Police JetBrainsMono Nerd Font…")
    try:
        data = urllib.request.urlopen(FONT_URL, timeout=120).read()
    except OSError as e:
        print(f"  pas téléchargée ({e}) : installe « JetBrainsMono Nerd Font » à la main")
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


def install_claude_plugin():
    """session-bar's Claude Code half (it writes the meters the bar shows), from this repository's marketplace."""
    claude = shutil.which("claude") or shutil.which(str(Path.home() / ".local/bin/claude"))
    if not claude:
        print("Claude Code absent : la barre de session restera vide (plugin session-bar@herdr-setup à installer ensuite)")
        return
    run = lambda *a: subprocess.run([claude, "plugin", *a], capture_output=True, text=True, timeout=300)
    run("marketplace", "add", (REPO / "claude-plugins").as_posix())  # fails harmlessly when already added
    run("marketplace", "update", "herdr-setup")
    r = run("install", "session-bar@herdr-setup")
    if r.returncode:  # already installed: bring it to this repository's version
        r = run("update", "session-bar@herdr-setup")
    if r.returncode:
        print(f"Plugin Claude Code session-bar non installé : {(r.stderr or r.stdout).strip().splitlines()[-1:]}")


# Pages opened by Claude Code on this machine (artifacts, Plannotator's review) open where the person looks: on the
# machine whose Herdr app shows the terminal (bin/herdr-open-url decides, the port-forward mod there opens them).
OPEN_HOOK_MATCHER = "Artifact|mcp__.*artifacts.*__(publish_version|publish_files|edit_version|create_from_type)"
OLD_OPEN_HOOKS = ("herdr-open-artifact", "herdr-open-url")


def claude_open_here(home):
    node = shutil.which("node")
    settings = Path.home() / ".claude" / "settings.json"
    if not node or not settings.parent.is_dir():
        return
    try:
        data = json.loads(settings.read_text(encoding="utf-8")) if settings.exists() else {}
    except ValueError:
        print(f"{settings} illisible : ouverture des pages sur la machine qui regarde non configurée")
        return
    script = home / "bin" / "herdr-open-url"
    browser = home / "bin" / "herdr-open-url.vbs" if os.name == "nt" else script
    env = data.setdefault("env", {})
    env.pop("PLANNOTATOR_REMOTE", None)
    env.update(CLAUDE_CODE_ARTIFACT_AUTO_OPEN="0", PLANNOTATOR_PORT="19432", PLANNOTATOR_BROWSER=str(browser))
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
    log = git("show", f"origin/{branch}:CHANGELOG.md") if newer(latest, installed) else ""
    # New mods come with the next version: offered from its catalogue; installing afterwards uses this one.
    fresh = json.loads(git("show", f"origin/{branch}:setup/mods.json"))["optional"]
    d = decisions(home)
    card = lambda m: {"id": m["id"], "label": m["label"], "desc": m["desc"], "later": m["id"] in d["later"], "never": m["id"] in d["never"]}
    offer = [card(m) for m in offers(fresh, d)]
    rest = [card(m) for m in available() if m["id"] not in d["installed"]]
    return {"current": installed, "latest": latest, "update": newer(latest, installed), "notes": changes(log, installed),
            "offer": offer, "new": sum(1 for m in offer if not m["later"]), "available": rest}


def signed_head(home, branch):
    """The commit of the newest version, once its tag is signed by the key kept at install and is what the branch points to."""
    git("fetch", "-q", "-f", "--tags", "origin", branch)
    tag = "v" + git("show", f"origin/{branch}:VERSION")
    try:
        git("-c", "gpg.format=ssh", "-c", f"gpg.ssh.allowedSignersFile={home / 'setup-signers'}", "verify-tag", tag)
    except subprocess.CalledProcessError:
        sys.exit(f"{tag} n'est pas signé par la clé de cette installation : mise à jour refusée.")
    commit = git("rev-parse", f"{tag}^{{commit}}")
    if commit != git("rev-parse", f"origin/{branch}"):
        sys.exit(f"{tag} ne correspond pas à la branche publiée : mise à jour refusée.")
    return commit


def update(home, add, never):
    d = decisions(home)
    branch = git("rev-parse", "--abbrev-ref", "HEAD")
    # A setup installed before signing has no key yet: this update is taken on trust and keeps the key it brings.
    if (home / "setup-signers").exists():
        git("merge", "-q", "--ff-only", signed_head(home, branch))
    else:
        git("pull", "-q", "--ff-only")
    fresh = json.loads((REPO / "setup" / "mods.json").read_text(encoding="utf-8"))["optional"]
    offered = {m["id"] for m in offers(fresh, d)}
    keep = {m["id"] for m in fresh if m["id"] in d["installed"]} | add
    later = (offered | d["later"]) - add - never
    arg = lambda xs: ",".join(sorted(xs)) or "-"
    # Same UTF-8 mode as this run: Mod updates reads the output as UTF-8. The new configure.py does the install.
    sys.exit(subprocess.run([sys.executable, "-X", f"utf8={sys.flags.utf8_mode}", str(REPO / "setup" / "configure.py"), "--home", str(home),
                             "--mods", arg(keep), "--never", arg(d["never"] | never), "--later", arg(later), "--no-font"]).returncode)


def doctor(home):
    """Prerequisites and their state; "ok" is false when something blocks the setup itself."""
    which = lambda c: shutil.which(c) or (str(Path.home() / ".local/bin" / c) if (Path.home() / ".local/bin" / c).exists() else None)
    tools = {c: which(c) for c in ("git", "herdr-app", "hc", "gh", "az", "devpod", "ssh", "claude")}
    setup = json.loads((home / "setup.json").read_text(encoding="utf-8")) if (home / "setup.json").exists() else None
    mods = []
    for m in CATALOGUE["optional"]:
        missing = [" or ".join(alts) for alts in m.get("needs", []) if not any(tools.get(a) or shutil.which(a) for a in alts)]
        mods.append({"id": m["id"], "supported": OS in m.get("os", [OS]), "installed": (home / "mods" / m["id"]).is_dir(), "missing": missing})
    return {"ok": bool(tools["git"] and tools["herdr-app"]), "os": OS, "python": platform.python_version(), "tools": tools,
            "font": bool(list(font_dir().glob("JetBrainsMonoNerdFont-*.ttf"))), "home": str(home),
            "installed_version": setup and setup.get("version"), "repo_version": VERSION, "mods": mods}


def main(argv):
    if "-h" in argv or "--help" in argv:
        print(__doc__)
        return
    mods = available()
    if "--list" in argv:
        for m in mods:
            print(f"{m['id']:16} {m['label']}: {m['desc']}")
        return
    home = Path(argv[argv.index("--home") + 1]).expanduser() if "--home" in argv else \
        Path(os.environ.get("HERDR_APP_HOME") or Path.home() / ".config" / "herdr-app")
    if "--doctor" in argv:
        print(json.dumps(doctor(home), indent=2))
        return
    if "--check" in argv:
        print(json.dumps(check(home), ensure_ascii=False))
        return
    d = decisions(home)
    add, never, later = ids(argv, "--add"), ids(argv, "--never"), ids(argv, "--later")
    standalone_later = later if "--mods" not in argv and "--update" not in argv else set()
    unknown = (add | never | standalone_later | ids(argv, "--mods")) - {m["id"] for m in CATALOGUE["optional"]}
    if unknown:
        sys.exit(f"Mods inconnus : {', '.join(sorted(unknown))} (voir --list)")
    if "--update" in argv:
        return update(home, add, never)
    known = None
    if d and "--mods" not in argv and (never or later) and not add:
        # Only answers to record: no reinstall.
        path = home / "setup.json"
        setup = json.loads(path.read_text(encoding="utf-8"))
        setup.update(known=sorted(d["known"] | never | later), never=sorted((d["never"] | never) - later), later=sorted((d["later"] | later) - never))
        path.write_text(json.dumps(setup, indent=2) + "\n", encoding="utf-8")
        return
    if d and "--mods" not in argv and add:
        # Afterwards: the mods installed now, plus --add; --never alone only records the answer.
        keep = d["installed"] | add
        known, never, later = d["known"] | add | never | later, (d["never"] | never) - add - later, (d["later"] | later) - add - never
    elif "--mods" in argv:
        keep = ids(argv, "--mods")
        if d:
            # An update: the mods decided on so far stay decided. From an older updater (no --later), a mod
            # nobody decided on is left out and offered, not installed.
            if "--later" not in argv:
                keep &= d["known"] | d["installed"]
                never, later = d["never"], d["later"]
            known = d["known"] | d["installed"] | keep | never | later
    elif "--all" in argv or not sys.stdin.isatty():
        keep = {m["id"] for m in mods}
    else:
        keep = ask(mods)
    keep &= {m["id"] for m in mods}
    install(home, keep, known, never, later)
    if "--no-font" not in argv:
        install_font()
    if "session-bar" in keep:
        install_claude_plugin()
    claude_open_here(home)
    print(f"Setup installé dans {home} avec : {', '.join(sorted(keep)) or 'aucun mod optionnel'}")


def demo():
    tree = {"id": "root", "type": "row", "children": [
        {"id": "a", "type": "block"},
        {"id": "s", "type": "stack", "active": "x", "children": [{"id": "x", "type": "block"}, {"id": "y", "type": "block"}]},
        {"id": "c", "type": "column", "children": [{"id": "z", "type": "block"}]}]}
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
    assert merge({"id": "other"}, shipped, bool) is shipped
    # The setup wraps r in a new column: the person's r moves in, at the setup's size.
    wrapped = {"id": "root", "type": "row", "children": [shipped["children"][0],
        {"id": "w", "type": "column", "size": {"px": 300}, "children": [blk("top"), {"id": "r", "type": "column", "size": {"weight": 1}, "children": [blk("b")]}]}]}
    mine2 = {"id": "root", "type": "row", "children": [{"id": "l", "type": "column", "children": [blk("p")]},
        {"id": "r", "type": "column", "size": {"px": 300}, "children": [blk("own"), blk("b"), blk("old")]}]}
    got = merge(mine2, wrapped, lambda m: m == "own")
    w = got["children"][1]
    assert [k["id"] for k in got["children"]] == ["l", "w"] and [k["id"] for k in w["children"]] == ["top", "r"], got
    assert merge({"id": "root", "type": "row", "children": [{"id": "m", "type": "row", "children": [blk("b", size={"px": 9})]}]},
                 {"id": "root", "type": "row", "children": [blk("b", size={"weight": 1})]}, bool)["children"] == [blk("b", size={"weight": 1})]
    assert w["children"][1]["size"] == {"weight": 1} and [k["id"] for k in w["children"][1]["children"]] == ["own", "b"], w
    log = "# Changelog\n\n## 2026.12.12.1\n- b\n\n## 2026.12.11.1\n- a\n"
    assert changes(log, "2026.12.11.1") == [{"version": "2026.12.12.1", "notes": ["b"]}]
    d = {"known": {"a", "b"}, "installed": {"a"}, "never": {"c"}, "later": {"b"}}
    cat = [{"id": i} for i in "abcd"]
    assert [m["id"] for m in offers(cat, d)] == ["b", "d"]  # b put off, d new; a installed, c refused
    out = prune(tree, {"x", "z"})
    assert [k["id"] for k in out["children"]] == ["a", "s"] and out["children"][1]["active"] == "y"


if __name__ == "__main__":
    demo() if sys.argv[1:] == ["--demo"] else main(sys.argv[1:])
