#!/usr/bin/env python3
"""Backend of the Herdr `timesheet` panel (file and state names keep the old name `temps`).

  temps.py state OPTS      -> JSON (cached in ~/.local/state/herdr/atimeus-YYYY-MM.json): the weeks of OPTS["month"] (default:
                              this month), drafts, the days left to fill last month, and a comment per project and day from
                              OPTS["commits"] = {taskId: {day: [lines]}} (gathered by the panel)
  temps.py save DATE ROWS  -> makes DATE hold ROWS ([{taskId, qty, comment}]): deletes changed entries, declares new ones
  temps.py suggest ARGS    -> a new comment for {"key", "lines"}, written even when one is cached
  temps.py tasks           -> fetches declarable tasks (list_timesheet_tasks) into tasks.json; `state` does it weekly

Drafts: ~/.local/state/herdr/temps-drafts.json
  { "2026-11-16": [ { "taskId": "...", "label": "Projet · Tache", "qty": 0.5, "comment": "..." } ] }
Ask Claude "prepare mon brouillon de temps d'aujourd'hui": it reads tasks.json and fills that file.

Atimeus is only reachable through the claude.ai connector, so everything goes through a headless
`claude -p` allowed one tool; JSON comes from the tool results in the stream, never the model's reply.
`save` re-reads the day afterwards and reports any difference with what was asked.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import time
from datetime import date, timedelta
from pathlib import Path

STATE = Path.home() / ".local/state/herdr"
DRAFTS = STATE / "temps-drafts.json"
CLAUDE = shutil.which("claude") or str(Path.home() / ".local/bin/claude")
HC = shutil.which("hc") or str(Path.home() / ".local/bin/hc")
# Comments are written on the machine of the space linked to the project, by the claude signed in there.
REMOTE_CLAUDE = 'c=$(command -v claude || echo "$HOME/.local/bin/claude"); "$c" -p "$1" --model haiku --tools "" --strict-mcp-config </dev/null'
GET = "mcp__claude_ai_atimeus__get_timesheet"


def claude_calls(tools: list[str], prompt: str) -> list[tuple[str, dict, str]]:
    """Runs claude -p with only `tools` allowed; returns (tool name, tool input, tool result text) in call order.
    A refused connector ran nothing, so that attempt is retried (two org connectors share the tool names)."""
    STATE.mkdir(parents=True, exist_ok=True)
    # ponytail: blind retry around the duplicate org "Atimeus" connector; drop it once the admin removes the duplicate
    for _ in range(3):
        out, refused, stderr = claude_once(tools, prompt)
        if out or not refused:
            break
    if not out:
        if refused:
            err = f"Connecteur « {refused} » refusé : connexion à refaire sur claude.ai"
        elif "claude auth login" in stderr:
            err = "Connexion Claude expirée : se reconnecter (claude auth login)"
        else:
            err = (stderr.strip().splitlines() or ["claude -p sans résultat"])[-1]
        raise SystemExit(json.dumps({"error": err}))
    return out


def claude_once(tools: list[str], prompt: str) -> tuple[list[tuple[str, dict, str]], str | None, str]:
    p = subprocess.run(
        [CLAUDE, "-p", prompt, "--model", "haiku", "--tools", "", "--allowedTools", *tools,
         "--output-format", "stream-json", "--verbose"],
        # claude.ai connectors connect in the background by default: the reply could come before Atiméüs is there.
        capture_output=True, text=True, timeout=240, cwd=STATE, stdin=subprocess.DEVNULL,
        env={**os.environ, "MCP_CONNECTION_NONBLOCKING": "false"})
    uses, out, refused, failed = {}, [], None, ""
    for line in p.stdout.splitlines():
        try:
            ev = json.loads(line)
        except ValueError:
            continue
        if isinstance(ev, dict) and ev.get("type") == "result" and ev.get("is_error"):
            failed = str(ev.get("result") or "")
        msg = ev.get("message") if isinstance(ev, dict) else None
        for c in (msg.get("content") or [] if isinstance(msg, dict) else []):
            if not isinstance(c, dict):
                continue
            if ev.get("isSynthetic") and c.get("type") == "text" and "was refused" in c.get("text", ""):
                server = re.search(r'MCP server "([^"]+)"', c["text"])
                refused = server.group(1) if server else "MCP"
            # Any other tool than the ones asked for is returned too: callers journal it, then refuse.
            if c.get("type") == "tool_use" and c.get("name") not in tools:
                out.append((c.get("name"), c.get("input") or {}, ""))
            elif c.get("type") == "tool_use":
                uses[c["id"]] = (c["name"], c.get("input") or {})
            elif c.get("type") == "tool_result" and c.get("tool_use_id") in uses:
                body = c.get("content")
                text = "".join(b.get("text", "") for b in body) if isinstance(body, list) else str(body)
                out.append((*uses[c["tool_use_id"]], text.replace("\r", "")))
    return out, refused, "\n".join(x for x in (p.stderr.strip(), failed) if x)


def claude(tool: str, prompt: str) -> list[tuple[dict, str]]:
    calls = claude_calls([tool], prompt)
    if other := [n for n, _, _ in calls if n != tool]:
        raise SystemExit(json.dumps({"error": f"Outil non demandé utilisé : {other[0]}"}))
    return [(i, t) for _, i, t in calls]


def validate(day: str, rows: list) -> list[str]:
    errs = []
    for i, r in enumerate(rows):
        if not isinstance(r, dict):
            errs.append(f"ligne {i + 1}: objet attendu")
            continue
        if not str(r.get("taskId") or "").strip():
            errs.append(f"ligne {i + 1}: taskId vide")
        q = r.get("qty")
        if isinstance(q, bool) or not isinstance(q, (int, float)) or q <= 0:
            errs.append(f"ligne {i + 1}: qty doit être > 0")
    if not errs and sum(r["qty"] for r in rows) > 1.0001:
        errs.append(f"{day}: somme des qty > 1")
    return errs


def load_drafts() -> dict:
    try:
        return json.loads(DRAFTS.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}
    except ValueError as e:
        raise SystemExit(json.dumps({"error": f"temps-drafts.json invalide: {e}"}))


def draft(day: str) -> list[dict]:
    return [{"taskId": r.get("taskId"), "qty": r.get("qty") or 0, "comment": r.get("comment") or ""}
            for r in load_drafts().get(day) or [] if isinstance(r, dict)]


def default_task() -> dict | None:
    """The first project task of tasks.json (written by `temps.py tasks`): used for days typed by hand."""
    try:
        t = json.loads((STATE / "tasks.json").read_text(encoding="utf-8"))["projectTasks"][0]
        return {"taskId": t["taskId"], "label": f'{t.get("project", "")} · {t.get("name", "")}'}
    except (FileNotFoundError, ValueError, KeyError, IndexError):
        return None


def month_days(today: date) -> list[str]:
    """Weekdays of the weeks that hold this month's days: from the Monday of the 1st's week to the Friday of the last day's
    week (so a few days of the months around it), shifting on the 1st."""
    first = today.replace(day=1)
    last = (first + timedelta(days=32)).replace(day=1) - timedelta(days=1)
    while first.weekday() > 4:  # a 1st on a weekend: the grid starts with the first weekday's week
        first += timedelta(days=1)
    while last.weekday() > 4:
        last -= timedelta(days=1)
    start, end = first - timedelta(days=first.weekday()), last - timedelta(days=last.weekday()) + timedelta(days=4)
    return [(start + timedelta(days=i)).isoformat() for i in range((end - start).days + 1) if (start + timedelta(days=i)).weekday() < 5]


def timesheets(months: list[tuple[int, int]], required: list[tuple[int, int]] | None = None) -> dict:
    """get_timesheet for each (year, month): without arguments Atimeus answers its closing month, which lags the calendar.
    Only `required` months (all by default) fail the call when they can't be read; the others are left out."""
    required = months if required is None else required
    calls = [{"year": y, "month": m} for y, m in months]
    prompt = (f"Call {GET} once per JSON object below, in order, passing each object EXACTLY as the arguments. "
              "Then reply OK.\n\n" + "\n".join(json.dumps(c) for c in calls))
    got = {}
    for inp, text in claude(GET, prompt):
        key = (inp.get("year"), inp.get("month"))
        if key in months:
            try:
                got[key] = json.loads(text)
            except ValueError:
                if key in required:
                    raise SystemExit(json.dumps({"error": f"{key[1]}/{key[0]} : {text[:200]}"}, ensure_ascii=False))
    if missing := [f"{m}/{y}" for y, m in required if (y, m) not in got]:
        raise SystemExit(json.dumps({"error": f"get_timesheet sans réponse pour {', '.join(missing)}"}))
    return got


def tasks_known() -> list[dict]:
    """The declarable tasks of tasks.json (written by `temps.py tasks`), project tasks first."""
    try:
        t = json.loads((STATE / "tasks.json").read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        return []
    return ([{"taskId": x["taskId"], "label": f'{x.get("project", "")} · {x.get("name", "")}', "group": x.get("project") or "Projets", "kind": "project"}
             for x in t.get("projectTasks", [])]
            + [{"taskId": x["taskId"], "label": x.get("name", ""), "group": x.get("category") or "Activités", "kind": "activity"}
               for x in t.get("activities", [])])


def entry_row(e: dict, labels: dict) -> dict:
    label = labels.get(e["taskId"]) or " · ".join(x for x in (e.get("project"), e.get("taskName")) if x)
    return {"workId": e["workId"], "taskId": e["taskId"], "label": label, "qty": float(e.get("quantity") or 0), "comment": e.get("comment") or ""}


def write_comments(missing: dict[str, list[str]], place: dict) -> tuple[dict, str | None]:
    """{key: comment} for `missing`, written by claude on `place`'s machine (this computer when it has none), in one call.
    Commit subjects are untrusted text: the call gets no tool and no MCP server at all."""
    prompt = ("Pour chaque clé du JSON ci-dessous, écris UN commentaire de saisie de temps en français (une à trois phrases "
              "courtes, style télégraphique, sans retour à la ligne) à partir des commits du jour (ticket puis sujet). "
              "Regroupe par thème (Corrections, Migration, Auth, Outillage...), cite les tickets entre parenthèses, ignore le "
              "bruit (style, merge, docs). Réponds uniquement par un objet JSON {clé: commentaire}, mêmes clés.\n\n"
              + json.dumps(missing, ensure_ascii=False))
    machine, folder = place.get("machine"), place.get("folder") or ""
    if machine:
        cmd = [HC, "exec", "--on", machine, "--timeout", "240", *(["--cwd", folder] if folder else []), "--", "bash", "-lc", REMOTE_CLAUDE, "_", prompt]
        cwd = STATE
    else:
        cmd = [CLAUDE, "-p", prompt, "--model", "haiku", "--tools", "", "--strict-mcp-config"]
        cwd = folder if folder and Path(folder).is_dir() else STATE
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=300, cwd=cwd, stdin=subprocess.DEVNULL)
        out, err = p.stdout, p.stderr
    except (OSError, subprocess.TimeoutExpired) as e:
        out, err = "", str(e)
    try:
        return json.loads(out[out.index("{"):out.rindex("}") + 1]), None
    except ValueError:
        where = machine or "cet ordinateur"
        if "claude auth login" in out + err:
            return {}, f"Connexion Claude expirée sur {where} : lancer claude auth login dans un de ses terminaux"
        return {}, f"Pas de suggestion de {where} : " + ((out + err).strip().splitlines() or ["aucune réponse"])[-1][:160]


def summarize_many(items: dict[str, list[str]], places: dict | None = None, force: bool = False) -> tuple[dict[str, str], str | None]:
    """One comment per key ("taskId|day") from its commit lines, one claude call per machine; cached by key and commit list.
    `places`: {taskId: {"machine", "folder"}} of the spaces linked to the projects. `force`: written again even when cached
    (a new suggestion asked from the editor). Returns the comments and a machine's failure, if any."""
    cache_file = STATE / "temps-propositions-projets.json"
    try:
        cache = json.loads(cache_file.read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        cache = {}
    missing = dict(items) if force else {k: v for k, v in items.items() if cache.get(k, {}).get("key") != "\n".join(v)}
    groups: dict[str, tuple[dict, dict]] = {}
    for k, v in missing.items():
        place = (places or {}).get(k.split("|")[0]) or {}
        groups.setdefault(json.dumps(place, sort_keys=True), (place, {}))[1][k] = v
    error = None
    for place, group in groups.values():
        got, failed = write_comments(group, place)
        error = failed or error
        for k, text in got.items():
            if k in group and isinstance(text, str) and text.strip():
                cache[k] = {"key": "\n".join(group[k]), "text": text.strip().replace("\n", " ")}
    if groups:
        cache_file.write_text(json.dumps(cache, ensure_ascii=False, indent=1), encoding="utf-8")
    return {k: cache[k]["text"] for k in items if k in cache and cache[k].get("key") == "\n".join(items[k])}, error


def project_proposals(commits: dict, days: list[str], places: dict | None = None) -> dict:
    """{day: {taskId: {"n": commits, "text": comment}}}: commits come from the spaces linked to each project (gathered by
    the panel on their machines); comments are written only for `days`."""
    out = {}
    for task_id, by_day in (commits or {}).items():
        for day, lines in (by_day or {}).items():
            if lines:
                out.setdefault(day, {})[task_id] = {"n": len(lines)}
    texts, _ = summarize_many({f"{t}|{d}": commits[t][d] for d in days for t in out.get(d, {})}, places)
    for key, text in texts.items():
        t, d = key.split("|")
        out[d][t]["text"] = text
    return out


def state(opts: dict | None = None) -> dict:
    opts = opts or {}
    commits, now = opts.get("commits") or {}, date.today()
    month = opts.get("month") or now.isoformat()[:7]
    shown = (int(month[:4]), int(month[5:7]))
    current = shown == (now.year, now.month)
    previous = (shown[0] - (shown[1] == 1), shown[1] - 1 or 12)
    tasks_file = STATE / "tasks.json"
    age = time.time() - tasks_file.stat().st_mtime if tasks_file.exists() else None
    # New projects show up within a week; an unusable list is retried hourly without blocking the refresh.
    if age is None or age > 7 * 86400 or (not tasks_known() and age > 3600):
        try:
            tasks()
        except SystemExit:
            if tasks_file.exists():  # tried again in an hour, whatever the list's age
                t = time.time() - 7 * 86400 + 3600
                os.utime(tasks_file, (t, t))
    today = now.isoformat()
    days = month_days(now if current else date(*shown, 1))
    months = sorted({(int(d[:4]), int(d[5:7])) for d in days} | ({previous} if current else set()))
    sheets = timesheets(months, required=[shown])
    status = {f"{y}-{m:02d}": s.get("status") for (y, m), s in sheets.items()}
    editable = {f"{y}-{m:02d}": bool((s.get("rights") or {}).get("canEdit")) for (y, m), s in sheets.items()}
    task_list = tasks_known()
    labels = {t["taskId"]: t["label"] for t in task_list}
    entries = {x["date"]: [entry_row(e, labels) for e in x.get("entries", [])]
               for s in sheets.values() for x in s.get("days", []) if x["date"] in days and x.get("entries")}
    for rows in entries.values():  # tasks only seen in entries (leave...) stay pickable
        for r in rows:
            if r["taskId"] not in labels:
                labels[r["taskId"]] = r["label"]
                task_list.append({"taskId": r["taskId"], "label": r["label"], "group": "Autres", "kind": "other"})
    open_days = sorted(x for s in sheets.values() for x in s.get("openDays", []) if x in days)
    declared = {d: sum(r["qty"] for r in rows) for d, rows in entries.items()}
    editable_days = [d for d in days if editable.get(d[:7])]
    want = [d for d in editable_days if d in open_days and d <= today
            and (declared.get(d, 0) < 0.999 or not any(r["comment"] for r in entries.get(d, [])))]
    drafts = {d: dr for d in editable_days if d not in entries and (dr := draft(d))}
    # Last month, while it's still open: its days left to fill (outside this month's weeks too).
    prev = sheets.get(previous) if current else None
    prev_declared = {x["date"]: float(x.get("totalQuantity") or 0) for x in (prev or {}).get("days", [])}
    past_todo = [d for d in (prev or {}).get("openDays", []) if prev_declared.get(d, 0) < 0.999] \
        if prev and (prev.get("rights") or {}).get("canEdit") else []
    return {"month": month, "days": days, "today": today, "pastTodo": past_todo, "status": status, "editable": editable,
            "locked": [d for d in days if not editable.get(d[:7])], "openDays": open_days, "declared": declared,
            "entries": entries, "tasks": task_list, "defaultTask": default_task(), "drafts": drafts,
            "projects": project_proposals(commits, sorted(set(want) | {today}), opts.get("places")),
            "at": int(time.time() * 1000)}


def plan(entries: list[dict], rows: list[dict]) -> tuple[list[dict], list[dict]]:
    """What to delete and what to declare so the day holds `rows`: identical entries are kept."""
    key = lambda taskId, qty, comment: (taskId, round(float(qty), 4), (comment or "").strip())
    want = [key(r["taskId"], r["qty"], r.get("comment")) for r in rows]
    remove = []
    for e in entries:
        k = key(e["taskId"], e["quantity"], e.get("comment"))
        if k in want:
            want.remove(k)
        else:
            remove.append(e)
    return remove, [{"taskId": t, "qty": q, "comment": c} for t, q, c in want]


def save(day: str, rows: list) -> dict:
    """Makes `day` hold exactly `rows` ([{taskId, qty, comment}]): deletes what changed, then declares what's new."""
    date.fromisoformat(day)
    if errs := validate(day, rows):
        return {"error": "; ".join(errs)}
    sheet = timesheet(day)
    if not (sheet.get("rights") or {}).get("canEdit"):
        return {"error": f"mois verrouillé ({sheet.get('status')})"}
    entries = next((x["entries"] for x in sheet.get("days", []) if x["date"] == day), [])
    remove, add = plan(entries, rows)
    if not remove and not add:
        return {"date": day, "ok": True, "unchanged": True}
    backup = STATE / f"temps-backup-{day}.json"
    if entries:
        backup.write_text(json.dumps(entries, ensure_ascii=False, indent=1), encoding="utf-8")
    delete = {"workIds": [e["workId"] for e in remove]}
    declares = [{"taskId": r["taskId"], "days": [day], "quantity": r["qty"], "comment": r["comment"] or None} for r in add]
    steps = ([f"Call mcp__claude_ai_atimeus__delete_time once with exactly this JSON as arguments: {json.dumps(delete)}. "
              "Wait for its result before anything else."] if remove else [])
    steps += ([f"Call mcp__claude_ai_atimeus__declare_time once per JSON object below, in order, passing each object EXACTLY "
               "as the arguments (same strings, same newlines).\n" + "\n".join(json.dumps(c, ensure_ascii=False) for c in declares)]
              if add else [])
    prompt = ("Do these steps strictly in order, one tool call at a time, never in parallel. "
              + " ".join(f"{i + 1}) {x}" for i, x in enumerate(steps)) + "\nThen reply OK.")
    calls = claude_calls(["mcp__claude_ai_atimeus__delete_time", "mcp__claude_ai_atimeus__declare_time"], prompt)
    with (STATE / "temps-journal.jsonl").open("a", encoding="utf-8") as j:  # every write Claude made, to trace a surprise later
        j.write(json.dumps({"at": time.strftime("%Y-%m-%d %H:%M:%S"), "day": day, "asked": {"delete": delete if remove else None, "declare": declares},
                            "calls": [{"tool": n.rsplit("__", 1)[-1], "input": i, "result": r[:500]} for n, i, r in calls]}, ensure_ascii=False) + "\n")
    extra = [i for n, i, _ in calls if not n.endswith(("delete_time", "declare_time"))] + \
        [i for n, i, _ in calls if n.endswith("delete_time") and i != delete] + \
        [i for n, i, _ in calls if n.endswith("declare_time") and same_call(i) not in [same_call(c) for c in declares]]
    if extra:
        return {"error": f"Claude a fait {len(extra)} appel(s) non demandé(s) : à vérifier dans Atiméüs (journal : temps-journal.jsonl)"}
    if remove and not any(n.endswith("delete_time") and i == delete for n, i, _ in calls):
        return {"error": "suppression non conforme : à vérifier dans Atiméüs" + (f", sauvegarde : {backup}" if entries else "")}
    after = next((x["entries"] for x in timesheet(day).get("days", []) if x["date"] == day), [])
    if plan(after, rows) != ([], []):
        return {"error": "la journée enregistrée ne correspond pas : à vérifier dans Atiméüs" + (f", sauvegarde : {backup}" if entries else "")}
    drafts = load_drafts()
    if drafts.pop(day, None) is not None:
        DRAFTS.write_text(json.dumps(drafts, ensure_ascii=False, indent=1), encoding="utf-8")
    return {"date": day, "ok": True, "deleted": len(remove), "declared": len(add)}


def same_call(args):
    """Claude sometimes passes the quantity as a string ("1.0") or reflows the comment's spacing: same call for Atimeus."""
    out = dict(args)
    try:
        out["quantity"] = float(out["quantity"])
    except (KeyError, TypeError, ValueError):
        pass
    if "comment" in out:
        out["comment"] = " ".join(str(out["comment"] or "").split()) or None
    return out


def demo():
    assert same_call({"taskId": "t", "quantity": "1.0"}) == {"taskId": "t", "quantity": 1.0} and same_call({"x": 1}) == {"x": 1}
    assert same_call({"quantity": 1, "comment": "a\n b "}) == same_call({"quantity": "1.0", "comment": "a b"}) and same_call({"comment": ""})["comment"] is None
    days = month_days(date(2026, 12, 2))
    assert days[0] == "2026-11-30" and days[-1] == "2027-01-01" and len(days) == 25
    assert month_days(date(2027, 2, 10))[0] == "2027-02-01" and len(month_days(date(2027, 2, 10))) == 20
    assert month_days(date(2026, 11, 5))[0] == "2026-11-02" and month_days(date(2026, 11, 5))[-1] == "2026-12-04"
    assert all(len(month_days(date(2026, m, 1))) in (20, 25) for m in range(1, 13))
    assert all(date.fromisoformat(d).weekday() < 5 for d in days)
    a = {"workId": "w1", "taskId": "A", "quantity": 0.5, "comment": "x"}
    b = {"workId": "w2", "taskId": "B", "quantity": 0.5, "comment": None}
    assert plan([a, b], [{"taskId": "A", "qty": 0.5, "comment": "x"}, {"taskId": "B", "qty": 0.5, "comment": ""}]) == ([], [])
    assert plan([a, b], [{"taskId": "A", "qty": 0.5, "comment": "x"}, {"taskId": "B", "qty": 0.25, "comment": ""}]) == \
        ([b], [{"taskId": "B", "qty": 0.25, "comment": ""}])
    assert plan([a], []) == ([a], [])
    assert validate("d", [{"taskId": "A", "qty": 0.75}, {"taskId": "B", "qty": 0.5}]) == ["d: somme des qty > 1"]
    # One comment call per machine of the linked spaces, failures kept, comments cached.
    global STATE, write_comments
    import tempfile
    real_state, real_write, calls = STATE, write_comments, []
    STATE = Path(tempfile.mkdtemp())

    def write_comments(missing, place):
        calls.append((place.get("machine"), sorted(missing)))
        return ({}, "off") if place.get("machine") == "off" else ({k: f"c {k}" for k in missing}, None)
    try:
        texts, error = summarize_many({"A|d": ["x"], "B|d": ["y"], "C|d": ["z"]}, {"A": {"machine": "pod"}, "B": {"machine": "pod"}, "C": {"machine": "off"}})
        assert sorted(calls) == [("off", ["C|d"]), ("pod", ["A|d", "B|d"])] and texts == {"A|d": "c A|d", "B|d": "c B|d"} and error == "off"
        calls.clear()
        assert summarize_many({"A|d": ["x"]}, {"A": {"machine": "pod"}})[0] == {"A|d": "c A|d"} and not calls
    finally:
        STATE, write_comments = real_state, real_write


def timesheet(day: str) -> dict:
    key = (int(day[:4]), int(day[5:7]))
    return timesheets([key])[key]


def tasks() -> dict:
    _, text = claude("mcp__claude_ai_atimeus__list_timesheet_tasks",
                     "Call mcp__claude_ai_atimeus__list_timesheet_tasks with no arguments, then reply OK.")[0]
    try:
        data = json.loads(text)
    except ValueError:
        data = None
    # A connector error comes back as text: never let it replace the task list.
    if not isinstance(data, dict) or not (data.get("projectTasks") or data.get("activities")):
        raise SystemExit(json.dumps({"error": "Liste des projets Atiméüs illisible : " + text.strip()[:160]}, ensure_ascii=False))
    tmp = STATE / "tasks.json.tmp"
    tmp.write_text(text, encoding="utf-8")
    tmp.replace(STATE / "tasks.json")
    return data


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "state"
    extra = json.loads(sys.argv[3]) if len(sys.argv) > 3 else None
    def suggest(a):
        if not a.get("lines"):
            return {"error": "aucun commit ce jour-là"}
        texts, error = summarize_many({a["key"]: a["lines"]}, {a["key"].split("|")[0]: a.get("place") or {}}, force=True)
        return {"text": texts[a["key"]]} if a["key"] in texts else {"error": error or "aucune suggestion"}
    actions = {"suggest": lambda: suggest(json.loads(sys.argv[2])), "state": lambda: state(json.loads(sys.argv[2]) if len(sys.argv) > 2 else None), "tasks": tasks, "demo": demo,
               "save": lambda: save(sys.argv[2], extra or [])}
    if cmd not in actions:
        raise SystemExit(json.dumps({"error": f"commande inconnue : {cmd}"}))
    out = json.dumps(actions[cmd](), ensure_ascii=False)
    if cmd == "state" and '"month"' in out:
        tmp = STATE / "atimeus.json.tmp"
        tmp.write_text(out, encoding="utf-8")
        tmp.replace(STATE / f"atimeus-{json.loads(out)['month']}.json")
    print(out)
