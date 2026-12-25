import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, Popup } from "gpui-base";
import { exec, theme, spaces, panes, focused, shared, appHome, checking, readTextFile, writeTextFile, window, run, layout } from "herdr";
import { dragPress, dragOver } from "./drag.js";
import { t as tr, loadStrings, lang } from "./i18n.js";

/** @typedef {import("gpui-kit").Color} Color */
/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("gpui-kit").AsyncContext} AsyncContext */
/** @typedef {import("gpui-kit").Task} Task */
/** @typedef {Record<string, Color>} Theme theme()'s tokens: the host types them as plain strings, they are #rrggbb colours */
/** @typedef {{ name: string, color: string }} Status a Status option; color is GitHub's name (GRAY, BLUE, RED…) */
/** @typedef {{ id: string, title: string, startDate: string, duration: number }} Iteration duration in days */
/**
 * @typedef {object} PhaseField the project's Phase/Milestone field: an iteration field or a single select
 * @property {"iteration" | "select"} kind
 * @property {string} field its name
 * @property {string[]} [options] a select's values, in order
 * @property {Iteration[]} [iterations] an iteration field's iterations
 */
/**
 * @typedef {object} Item a project item, as bin/gh-project prints it
 * @property {number | null} n the issue or PR number (null for a draft)
 * @property {string} title
 * @property {string | null} url
 * @property {string | null} repo "owner/name"
 * @property {"ISSUE" | "PULL_REQUEST" | "DRAFT_ISSUE" | string} type
 * @property {string | null} state OPEN, CLOSED, MERGED
 * @property {string | null} status its Status option's name
 * @property {string | null} phase its select phase value
 * @property {string | null} phaseId its iteration's id
 * @property {string | null} who the first assignee, or the Agent field
 * @property {[string, string, string | null][]} fields [name, value, color] in the project's field order
 * @property {string | null} updated ISO time
 */
/** @typedef {{ number: number, title: string, url: string, statuses: Status[], phase: PhaseField | null, items: Item[] }} Project */
/** @typedef {{ repo: string | null, projects: Project[], error?: string }} Result bin/gh-project's answer; error "scope" | "auth" | a message */
/** @typedef {{ repo: string | null, has?: boolean, error?: string }} CheckResult bin/gh-project --check's answer */
/**
 * @typedef {Result & { stale?: string, failedAt?: number, failed?: string }} Data what the block shows:
 * stale = the error of a failed refresh over kept data, failed = the error of a first load that failed
 */
/**
 * @typedef {object} Config config.json, per repository ("owner/name") or remote URL
 * @property {Record<string, number>} project the chosen project number, per repo
 * @property {Record<string, "repo" | "all">} scope items of this repo only, or of every repo in the project
 * @property {Record<string, boolean>} known whether the block showed for a remote URL, to show or hide it at once
 */
/** @typedef {"blocked" | "done" | "progress" | "ready" | "backlog"} Kind */
/** @typedef {{ title: string, sub: string, left?: number, done: number, total: number }} PhaseLine */
/** @typedef {{ p: Project, kinds: Record<string, Kind>, items: Item[], out: Element[], list: Element[], foot: Element | null }} Body */
/** @typedef {{ folder: string, machine: string | null }} Where the active folder and the machine it is on */
/** @typedef {{ cancel(): void }} Slide the running slide's task */

/** @param {Color} c @returns {Color} */
const islandFill = (c) => {
  const o = shared("islands.opacity");
  if (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  return /** @type {Color} */ (c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0"));
};

// "Projet": the open GitHub project (Projects v2) linked to the active space's repository. Its block has
// a fixed height (the layout's) where only the item list scrolls; it hides itself when the repository
// isn't on GitHub or has no open project.
const BLOCK = "gh-project";
const REFRESH_MS = 120000;
const MONO = "JetBrainsMono Nerd Font";
const COUNTER_W = 70; // "à l'instant", "59 min": fixed so the title beside it doesn't shift as it changes
/** @param {number} ms @returns {string} */
const hhmm = (ms) => new Date(ms).toTimeString().slice(0, 5);

/** @typedef {{ id?: string, hidden?: boolean, size?: { px?: number }, children?: LayoutNode[] }} LayoutNode */
/** @param {LayoutNode} node @param {string} id @returns {LayoutNode | null} */
function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// Herdr's layout doesn't animate: resizes block `id` to `to` px by steps (220 ms, ease-out) so its neighbours
// slide. Starts from the block's current size; a newer slide on the same owner stops this one. The first one is instant.
/**
 * @param {{ slideTask?: Task | null, slid?: boolean }} owner
 * @param {Context} cx
 * @param {string} id
 * @param {number} to
 * @param {(() => void) | null} [done]
 */
function slideBlock(owner, cx, id, to, done) {
  owner.slideTask?.cancel();
  const from = find(/** @type {LayoutNode} */ (layout()), id)?.size?.px ?? to, start = Date.now();
  if (!owner.slid || from === to) { owner.slid = true; run("layout.resize", { id, px: to }); return done?.(); }
  owner.slideTask = cx.timer.every(16, () => {
    const k = Math.min(1, (Date.now() - start) / 220), eased = 1 - Math.pow(1 - k, 3);
    run("layout.resize", { id, px: Math.round(from + (to - from) * eased) });
    if (k < 1) return;
    owner.slideTask.cancel(); owner.slideTask = null; done?.();
  });
}
// A bin script in UTF-8 (French errors stay readable on Windows), with Homebrew's and the system's folders added after
// the PATH (an app started from the Dock may lack them).
const PATH_SH = 'PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin" exec "$@"';
/**
 * @param {string} script
 * @param {string[]} args
 * @param {{ timeout?: number }} [opts]
 */
const py = (script, args, opts) => (window()?.platform === "windows"
  ? exec("python", ["-X", "utf8", script, ...args], opts)
  : exec("sh", ["-c", PATH_SH, "sh", "python3", "-X", "utf8", script, ...args], opts));
const CONFIG_PATH = () => `${appHome()}/mods/gh-project/config.json`;

const DONE_RE = /^(done|fait|terminée?|closed|completed?|shipped|merged|livrée?)$/i;
const BLOCKED_RE = /block|bloqu/i;
const PROGRESS_RE = /progress|cours|doing|review|wip/i;
const READY_RE = /ready|prêt|pret|todo|à faire/i;
const GROUPS = ["blocked", "progress", "ready"];

// gh can't read projects: the token lacks read:project ("scope") or gh isn't logged in ("auth"). Both show the block.
const BLOCKED = ["scope", "auth"];
const LOGIN = ["gh", "auth", "login", "-h", "github.com", "-s", "read:project"];
/** @param {string} name @param {Color} color @param {number} [size] */
const icon = (name, color, size = 12) => svg(`mods/gh-project/${name}.svg`).size(size).flex_none().text_color(color);
/** @param {Theme} t @param {string | null | undefined} c GitHub's colour name @returns {Color} */
const tone = (t, c) => (/** @type {Record<string, Color>} */ ({ GRAY: t.dim, BLUE: t.ansi4, GREEN: t.ansi2, YELLOW: t.ansi11 ?? t.ansi3, ORANGE: t.ansi3, RED: t.ansi1, PINK: t.ansi13 ?? t.ansi5, PURPLE: t.ansi5 })[c] ?? t.dim);
/** @param {Theme} t @param {string} g @returns {Color} */
const groupTone = (t, g) => (/** @type {Record<string, Color>} */ ({ blocked: t.ansi1, progress: t.ansi3, ready: t.ansi4 }))[g];

/** @param {number} ms @returns {string} */
function ago(ms) {
  const min = Math.floor((Date.now() - ms) / 60000);
  if (min < 1) return tr("time.now");
  if (min < 60) return tr("time.min", { n: min });
  if (min < 48 * 60) return tr("time.h", { n: Math.floor(min / 60) });
  return tr("time.d", { n: Math.floor(min / 1440) });
}

// Each Status option as blocked | done | progress | ready | backlog, read from its color, name and place:
// red is blocked; Done (or the last option) is done; from the first yellow/orange or "in progress" one up
// to done is progress; blue or "ready" ones before it are ready; the rest is backlog.
/** @param {Status[]} statuses @returns {Record<string, Kind>} */
export function statusKinds(statuses) {
  /** @param {Status} s */
  const blocked = (s) => s.color === "RED" || BLOCKED_RE.test(s.name);
  let done = statuses.findIndex((s) => DONE_RE.test(s.name));
  if (done < 0) done = statuses.map((s, i) => (blocked(s) ? -1 : i)).reduce((a, b) => Math.max(a, b), -1);
  const start = statuses.findIndex((s, i) => i !== done && !blocked(s) && (s.color === "YELLOW" || s.color === "ORANGE" || PROGRESS_RE.test(s.name)));
  /** @type {Record<string, Kind>} */
  const kinds = {};
  statuses.forEach((s, i) => {
    kinds[s.name] = blocked(s) ? "blocked" : i === done ? "done"
      : start >= 0 && i >= start && (done < 0 || i < done) ? "progress"
      : (start < 0 || i < start) && (s.color === "BLUE" || READY_RE.test(s.name)) ? "ready" : "backlog";
  });
  return kinds;
}

/** @param {Record<string, Kind>} kinds @param {Item} it */
const isDone = (kinds, it) => kinds[it.status] === "done" || it.state === "CLOSED" || it.state === "MERGED";

// The phase line: the current iteration, or the first value of a Phase/Milestone field with open items.
/** @param {Project} p @param {Record<string, Kind>} kinds @param {Item[]} items @returns {PhaseLine | null} */
function phaseOf(p, kinds, items) {
  const ph = p.phase;
  if (!ph) return null;
  if (ph.kind === "iteration") {
    const day = 86400000, now = Date.now();
    const cur = ph.iterations.find((it) => { const s = Date.parse(it.startDate); return s <= now && now < s + it.duration * day; });
    if (!cur) return null;
    const of = items.filter((it) => it.phaseId === cur.id);
    const end = Date.parse(cur.startDate) + cur.duration * day;
    /** @param {number} ms */
    const fmt = (ms) => new Date(ms).toLocaleDateString(lang() === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short" });
    return { title: cur.title, sub: `${fmt(Date.parse(cur.startDate))} → ${fmt(end - day)}`, left: Math.ceil((end - now) / day),
      done: of.filter((it) => isDone(kinds, it)).length, total: of.length };
  }
  const i = ph.options.findIndex((o) => items.some((it) => it.phase === o && !isDone(kinds, it)));
  if (i < 0) return null;
  const of = items.filter((it) => it.phase === ph.options[i]);
  return { title: `${ph.field} ${ph.options[i]}`, sub: tr("phase.of", { n: i + 1, total: ph.options.length }), done: of.filter((it) => isDone(kinds, it)).length, total: of.length };
}

export default class GhProject extends View {
  /**
   * @param {import("gpui-shell").Props | undefined} _props
   * @param {AsyncContext} cx
   */
  init(_props, cx) {
    /** @type {string | null} the machine|folder last loaded */
    this.key = null;
    /** @type {Data | null} */
    this.data = null;
    /** @type {boolean} */
    this.loading = false;
    /** @type {number} the latest load: older ones drop their answer */
    this.seq = 0;
    /** @type {Map<string, { data: Result, at: number }>} */
    this.last = new Map(); // url → { data, at }: the last success per repo, kept through a failed load after a space change
    /** @type {Config} */
    this.config = { project: {}, scope: {}, known: {} };
    /** @type {string | null} config.json as last read or written: what writeTextFile compares against */
    this.configText = null;
    /** @type {boolean | undefined} whether the block is shown (undefined until the first decision) */
    this.shownState = undefined;
    /** @type {number | null} when the shown data was loaded */
    this.loadedAt = null;
    /** @type {string} */
    this.focusSeen = undefined;
    /** @type {string | null | undefined} the counter as last rendered */
    this.agoShown = undefined;
    /** @type {Task | null} */
    this.slideTask = null;
    /** @type {boolean} */
    this.slid = false;
    /** @type {number} the block's full height, px */
    this.full = undefined;
    /** @type {string | null} the row id under the pointer */
    this.pointerRow = null;
    /** @type {string | null | undefined} the row whose card shows */
    this.hoverId = undefined;
    /** @type {boolean} */
    this.cardHovered = false;
    /** @type {Task} */
    this.openTask = undefined;
    /** @type {Task} */
    this.closeTask = undefined;
    if (checking()) return;
    cx.spawn(async (cx) => { await loadStrings(); cx.notify(); });
    cx.spawn(async (cx) => {
      try {
        const raw = await readTextFile(CONFIG_PATH());
        this.configText = raw;
        this.config = { project: {}, scope: {}, known: {}, ...JSON.parse(raw) }; cx.notify();
      } catch {}
    });
    cx.timer.every(REFRESH_MS, (cx) => { if (window()?.visible === false) return; this.load(cx, true); });
    // A hidden block isn't drawn: this notices the space or folder change that may show it again (focused() is the
    // cheap tell; load() reads the whole context only then).
    cx.timer.every(1000, (cx) => {
      const f = focused(), seen = `${f?.space}|${f?.tab}|${f?.pane}|${f?.cwd}`;
      if (seen !== this.focusSeen) { this.focusSeen = seen; this.load(cx, false); }
    });
    // Redraws only when the counter would read differently.
    cx.timer.every(10000, (cx) => { if (window()?.visible !== false && this.loadedAt && ago(this.loadedAt) !== this.agoShown) cx.notify(); });
  }

  /** @returns {Where | null} */
  context() {
    const s = spaces().find((x) => x.active);
    const f = focused();
    const all = panes().filter((p) => p.cwd && p.tab === f?.tab);
    const folder = (all.find((p) => p.focused) ?? all[0])?.cwd || s?.folder;
    return folder ? { folder, machine: s?.machine ?? null } : null;
  }

  /** @param {Context} cx @param {boolean} force reload even when the folder hasn't changed */
  load(cx, force) {
    const ctx = this.context();
    const key = ctx ? `${ctx.machine ?? ""}|${ctx.folder}` : "";
    if (!force && key === this.key) return;
    if (key !== this.key) this.data = null;
    this.key = key;
    const seq = ++this.seq;
    this.loading = true;
    cx.spawn(async (cx) => {
      /** @type {Result} */
      let data;
      /** @type {string | null} */
      let url = null;
      try {
        if (!ctx) throw new Error("none");
        const remote = await exec("git", ["-C", ctx.folder, "remote", "get-url", "origin"], { on: ctx.machine, timeout: 20000 });
        if (remote.code !== 0) throw new Error("none");
        url = remote.stdout.trim();
        // A repo seen before shows (or hides) the block at once, with "Chargement…" until GitHub answers.
        const known = this.config.known?.[url];
        if (!force && known !== undefined && seq === this.seq) this.setShown(known, cx);
        // Otherwise a ~0.5 s check (does it have an open project?) shows it before the full load (~5 s).
        if (!force && !known) {
          const c = await py(`${appHome()}/bin/gh-project`, ["--check", url], { timeout: 20000 }).then((r) => /** @type {CheckResult} */ (JSON.parse(r.stdout))).catch(() => /** @type {CheckResult | null} */ (null));
          if (seq === this.seq && (c?.has || BLOCKED.includes(c?.error))) this.setShown(true, cx);
        }
        const r =await py(`${appHome()}/bin/gh-project`, [url], { timeout: 120000 });
        data = JSON.parse(r.stdout);
      } catch (e) { data = { repo: null, projects: [], ...(url && { error: String(/** @type {Error} */ (e)?.message ?? e) }) }; }
      if (seq !== this.seq) return;
      // A failed refresh keeps what was shown; a first failure (other than the missing scope) shows nothing.
      // The counter keeps the last success: a failed refresh turns it amber instead of resetting it.
      // A failed load (rate limit, network) never changes whether the block shows: it keeps the repo's last success
      // (counter amber) or says what failed. Only an answer from GitHub opens or folds it.
      const prev = url && this.last.get(url), failed = data.error && !BLOCKED.includes(data.error);
      if (failed && prev) { this.data = { ...prev.data, stale: data.error, failedAt: Date.now() }; this.loadedAt = prev.at; }
      else if (failed) { this.data = { repo: data.repo, projects: [], failed: data.error }; this.loadedAt = null; }
      else { this.data = data; this.loadedAt = Date.now(); if (url && data.projects?.length) this.last.set(url, { data, at: this.loadedAt }); }
      this.loading = false;
      const shown = failed ? this.shownState === true || Boolean(this.config.known?.[url]) : Boolean(this.data.projects?.length) || BLOCKED.includes(this.data.error);
      this.setShown(shown, cx);
      if (url && (!data.error || BLOCKED.includes(data.error)) && this.config.known?.[url] !== shown) {
        this.config.known = { ...this.config.known, [url]: shown };
        this.save();
      }
      cx.notify();
    });
  }

  /** @param {boolean} shown @param {Context} cx */
  setShown(shown, cx) {
    // Starts shown (a mod starts only once its block shows); then only with a project or the missing scope.
    if (checking() || shown === this.shownState) return;
    const first = this.shownState === undefined;
    this.shownState = shown;
    const node = find(/** @type {LayoutNode} */ (layout()), BLOCK);
    if (!this.slideTask) this.full = node?.size?.px || this.full || 400;
    if (first) { this.slid = true; return run(shown ? "layout.show" : "layout.hide", { id: BLOCK }); }
    // Grows from 0 when shown, shrinks to 0 then hides (back at full size for the next show).
    if (shown && node?.hidden) { run("layout.resize", { id: BLOCK, px: 0 }); run("layout.show", { id: BLOCK }); }
    slideBlock(this, cx, BLOCK, shown ? this.full : 0, shown ? null : () => { run("layout.hide", { id: BLOCK }); run("layout.resize", { id: BLOCK, px: this.full }); });
  }

  /** @param {string} id @param {boolean} hovered @param {Context} cx */
  hoverRow(id, hovered, cx) {
    if (hovered) this.pointerRow = id;
    else if (this.pointerRow === id) this.pointerRow = null;
    this.closeTask?.cancel(); this.openTask?.cancel();
    if (!hovered) return this.scheduleClose(cx);
    if (this.hoverId === id) return;
    /** @param {Context} cx */
    const show = (cx) => { this.hoverId = id; cx.notify(); };
    if (this.hoverId) show(cx); else this.openTask = cx.timer.after(400, show);
  }

  /** @param {Context} cx */
  scheduleClose(cx) {
    this.closeTask?.cancel();
    this.closeTask = cx.timer.after(300, (cx) => {
      if (this.cardHovered) return;
      const next = this.pointerRow ?? null;
      if (next === this.hoverId) return;
      this.hoverId = next; cx.notify();
    });
  }

  /** @param {string} text @param {Color} color @param {Color} [bg] */
  chip(text, color, bg) {
    return div().flex_none().max_w(110).truncate().h(16).px(6).flex().items_center().rounded_full().bg(bg ?? `${color}26`).text_size(10.5).text_color(color).child(text);
  }

  /**
   * A segmented control.
   * @template {string | number} V
   * @param {Theme} t
   * @param {string} id
   * @param {[V, string, (string | number)?][]} options [value, label, count]
   * @param {V} current
   * @param {(value: V, cx: Context) => void} pick
   */
  seg(t, id, options, current, pick) {
    return h_flex().gap(2).p(2).rounded(7).bg(`${t.foreground}0d`).children(options.map(([value, label, extra]) => {
      const on = value === current;
      return h_flex().id(`ghp-${id}-${value}`).flex_1().min_w(0).justify_center().gap(4).py(3).rounded(5).text_size(11).font_semibold()
        .when(on, (el) => el.bg(`${t.accent}33`).text_color(t.foreground))
        .when(!on, (el) => el.text_color(t.dim).cursor_pointer().hover((s) => s.text_color(t.foreground)).on_click((_e, cx) => pick(value, cx)))
        .child(div().truncate().child(label))
        .when(extra != null, (el) => el.child(div().flex_none().font_family(MONO).text_size(10.5).text_color(t.dim).child(String(extra))));
    }));
  }

  /** @param {Theme} t @param {Item} it @param {Record<string, Kind>} kinds @param {Project} p */
  card(t, it, kinds, p) {
    const kind = it.type === "PULL_REQUEST" ? "git-pull-request" : it.type === "DRAFT_ISSUE" ? "pencil" : "circle-dot";
    const statusColor = (p.statuses.find((s) => s.name === it.status) ?? {}).color;
    /** @param {[string, string, string | null]} field */
    const value = ([, v, color]) => (color ? this.chip(v, tone(t, color)) : div().min_w(0).text_size(11.5).text_color(t.foreground).child(v));
    return v_flex().w(300).p(12).gap(4).rounded(14).bg(t.popover ?? t.chrome).border_1().border_color(t.border).shadow_lg().text_color(t.foreground)
      .child(h_flex().gap(6).items_center().text_size(11).text_color(t.dim)
        .child(icon(kind, t.dim))
        .child(div().font_family(MONO).child(it.n ? `#${it.n}` : tr("card.draft")))
        .when(Boolean(it.repo && it.repo !== this.data?.repo), (el) => el.child(div().truncate().child(it.repo)))
        .child(div().flex_1())
        .when(Boolean(it.updated), (el) => el.child(div().flex_none().child((Date.now() - Date.parse(it.updated) < 60000 ? tr("card.updatedNow") : tr("card.updated", { ago: ago(Date.parse(it.updated)) }))))))
      .child(div().text_size(13).font_semibold().mt(2).mb(6).child(it.title))
      .children((it.fields.length ? it.fields : /** @type {Item["fields"]} */ ([["Status", it.status ?? tr("card.noStatus"), statusColor]])).map((f) => h_flex().gap(8).items_start().min_h(18)
        .child(div().w(92).flex_none().text_size(11.5).text_color(t.dim).child(f[0]))
        .child(h_flex().flex_1().min_w(0).child(value(f)))));
  }

  /** @param {Theme} t @param {Item} it @param {Project} p @param {Color} color */
  row(t, it, p, color) {
    const id = `${p.number}-${it.n ?? it.title}`;
    return h_flex().id(`ghp-row-${id}`).h(26).px(6).gap(7).items_center().rounded(7).cursor_pointer().hover((s) => s.bg(t.hover))
      .on_hover((h, cx) => this.hoverRow(id, h, cx))
      .on_click((_e, cx) => { if (it.url) cx.open_url(it.url); })
      .child(div().size(8).flex_none().rounded_full().bg(color))
      .child(div().w(26).flex_none().font_family(MONO).text_size(10.5).text_color(t.dim).child(it.n ? `#${it.n}` : ""))
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(it.n ? t.foreground : t.dim).when(!it.n, (el) => el.italic()).child(it.title))
      .when(Boolean(it.who), (el) => el.child(this.chip(it.who, t.muted, `${t.foreground}12`)));
  }

  /** @param {Theme} t @param {Data} d @returns {Body} */
  body(t, d) {
    const repo = d.repo;
    const projects = d.projects;
    const p = projects.find((x) => x.number === this.config.project[repo]) ?? projects[0];
    const kinds = statusKinds(p.statuses);
    const repos = new Set(p.items.map((it) => it.repo).filter(Boolean));
    const all = repos.size > 1 && this.config.scope[repo] === "all";
    const items = all ? p.items : p.items.filter((it) => !it.repo || it.repo === repo);
    const done = items.filter((it) => isDone(kinds, it)).length;
    const counts = p.statuses.map((s) => ({ ...s, n: items.filter((it) => it.status === s.name).length })).filter((s) => s.n);
    const phase = phaseOf(p, kinds, items);
    /** @type {Element[]} */
    const out = [];
    /** @param {"project" | "scope"} field @param {number | string} value @param {Context} cx */
    const pick = (field, value, cx) => { this.config[field] = /** @type {any} the value fits its field: a number for project, "repo" | "all" for scope */ ({ ...this.config[field], [repo]: value }); this.save(); cx.notify(); };
    if (projects.length > 1) out.push(this.seg(t, "proj", projects.map((x) => [x.number, x.title]), p.number, (v, cx) => pick("project", v, cx)));
    if (repos.size > 1) out.push(this.seg(t, "scope", [["repo", tr("scope.repo"), p.items.filter((it) => !it.repo || it.repo === repo).length], ["all", tr("scope.all"), p.items.length]],
      all ? "all" : "repo", (v, cx) => pick("scope", v, cx)));
    if (phase) out.push(v_flex().mx(6).mt(2).px(9).py(8).rounded(9).bg(`${t.foreground}08`).gap(7)
      .child(h_flex().gap(6).items_center().text_size(11.5)
        .child(icon("flag", t.accent, 13))
        .child(div().flex_none().font_semibold().child(phase.title))
        .child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(phase.sub))
        .child(phase.left != null ? div().flex_none().text_size(11).text_color(phase.left <= 2 ? t.ansi1 : t.ansi3).child(tr("phase.left", { n: phase.left }))
          : div().flex_none().font_family(MONO).text_size(10.5).child(`${phase.done} / ${phase.total}`)))
      .child(div().h(4).rounded(2).bg(`${t.foreground}0d`).child(div().h(4).rounded(2).bg(t.accent).w(`${Math.max(2, Math.round(100 * phase.done / Math.max(1, phase.total)))}%`))));
    out.push(v_flex().px(6).pt(8).gap(6)
      .child(h_flex().justify_between().text_size(11).text_color(t.dim).child(tr("progress.title"))
        .child(div().font_family(MONO).text_size(10.5).text_color(t.foreground).child(tr("progress.done", { done, total: items.length }))))
      .child(h_flex().h(6).gap(2).rounded(3).overflow_hidden().bg(`${t.foreground}0d`)
        .children(counts.map((s) => div().h(6).flex_grow(s.n).flex_basis(0).bg(tone(t, s.color)))))
      .child(h_flex().flex_wrap()
        .children(counts.map((s) => h_flex().w_1_2().pr(6).h(18).gap(6).items_center().text_size(11).text_color(t.muted)
          .child(div().size(8).flex_none().rounded_full().bg(tone(t, s.color)))
          .child(div().flex_1().min_w(0).truncate().child(s.name))
          .child(div().flex_none().font_family(MONO).text_size(10.5).text_color(t.foreground).child(String(s.n)))))));
    out.push(div().h(1).mx(6).mt(4).mb(2).bg(`${t.foreground}14`));
    const order = Object.fromEntries(p.statuses.map((s, i) => [s.name, i]));
    /** @type {Element[]} */
    const list = [];
    let listed = 0;
    for (const g of GROUPS) {
      const label = tr(`group.${g}`);
      const group = items.filter((it) => kinds[it.status] === g && !isDone(kinds, it)).sort((a, b) => (order[b.status] ?? 0) - (order[a.status] ?? 0));
      if (!group.length) continue;
      listed += group.length;
      const c = groupTone(t, g);
      list.push(h_flex().h(22).px(6).gap(6).items_center().text_size(10.5).font_bold().text_color(c).child(label.toUpperCase())
        .child(div().px(6).rounded_full().bg(`${c}26`).text_color(c).child(String(group.length))));
      list.push(...group.map((it) => this.row(t, it, p, tone(t, (p.statuses.find((s) => s.name === it.status) ?? {}).color))));
    }
    const rest = p.statuses.filter((s) => kinds[s.name] === "backlog").map((s) => /** @type {[string, number]} */ ([s.name, items.filter((it) => it.status === s.name && !isDone(kinds, it)).length])).filter(([, n]) => n);
    const none = items.filter((it) => !it.status && !isDone(kinds, it)).length;
    const parts = [...rest.map(([s, n]) => tr("rest.inStatus", { n, status: s })), ...(none ? [tr("rest.noStatus", { n: none })] : [])];
    /** @type {Element | null} */
    let foot = null;
    if (!listed && !parts.length) list.push(div().h(24).px(6).flex().items_center().text_size(11.5).text_color(t.dim).child(tr("list.allDone")));
    if (parts.length) foot = div().id("ghp-rest").h(24).px(6).flex().items_center().text_size(11).text_color(t.dim).cursor_pointer()
      .hover((s) => s.text_color(t.foreground)).on_click((_e, cx) => cx.open_url(p.url)).child(tr("rest.onGithub", { parts: parts.join(", ") }));
    return { p, kinds, items, out, list, foot };
  }

  // writeTextFile only replaces the file it is shown as last seen: on a stale snapshot it reads it again and retries once.
  save() {
    const text = JSON.stringify(this.config, null, 2) + "\n";
    /** @param {string | null} expected */
    const write = (expected) => writeTextFile(CONFIG_PATH(), text, expected).then(() => { this.configText = text; });
    write(this.configText).catch(() => readTextFile(CONFIG_PATH()).then(write)).catch(() => {});
  }

  /** @param {Context} cx */
  render(cx) {
    const t = /** @type {Theme} */ (theme());
    const ctx = this.context();
    const key = ctx ? `${ctx.machine ?? ""}|${ctx.folder}` : "";
    if (key !== this.key && !checking()) this.load(cx, false);
    const d = this.data;
    this.agoShown = this.loadedAt && ago(this.loadedAt);
    const scope = d?.error === "scope", auth = d?.error === "auth";
    const has = Boolean(d?.projects?.length);
    /** @param {string} [title] */
    const header = (title) => h_flex().px(4).h(20).items_center().gap(8).cursor_grab().on_mouse_down("left", (e) => dragPress(BLOCK, tr("header.title"), e))
      .child(div().flex_none().text_size(13).font_bold().child(tr("header.title")))
      .child(div().flex_1().min_w(0).truncate().font_family(MONO).text_size(10.5).text_color(t.dim).child(title ?? ""))
      .when(Boolean(this.loadedAt), (el) => el.child(div().id("ghp-updated").flex_none().w(COUNTER_W).flex().justify_end().font_family(MONO).text_size(10.5).text_color(d?.stale ? t.ansi3 : t.dim)
        .tooltip(d?.stale ? tr("header.staleTip", { time: hhmm(this.loadedAt), failed: hhmm(d.failedAt), error: d.stale }) : tr("header.updatedAt", { time: hhmm(this.loadedAt) })).child(ago(this.loadedAt))))
      .when(Boolean(view?.p?.url), (el) => el.child(div().id("ghp-open").px(2).cursor_pointer().tooltip(tr("header.open"))
        .on_click((_e, cx) => cx.open_url(view.p.url)).child(icon("external-link", t.dim, 13))))
      .child(div().id("ghp-refresh").px(2).cursor_pointer().tooltip(tr("header.refresh")).on_click((_e, cx) => { this.load(cx, true); cx.notify(); })
        .child(svg(`state-icons/${this.loading ? "refreshing" : "refresh"}.svg`).size(12).flex_none().text_color(this.loading ? t.working : t.dim)));
    /** @type {Body | null} */
    let view = null;
    /** @type {Element[]} */
    let content;
    /** @type {Element[] | null} */
    let list = null;
    /** @type {Element | null} */
    let foot = null;
    if (has) {
      view = this.body(t, d);
      content = [header(view.p.title), ...view.out];
      list = view.list;
      foot = view.foot;
    } else if (scope) {
      const cmd = "gh auth refresh -h github.com -s read:project";
      content = [header(""), v_flex().px(6).py(4).gap(8)
        .child(h_flex().gap(7).items_center().text_size(12).font_semibold().text_color(t.ansi3).child(icon("triangle-alert", t.ansi3, 14)).child(tr("auth.scopeTitle")))
        .child(div().px(8).py(6).rounded(7).bg(`${t.foreground}0d`).font_family(MONO).text_size(10.5).child(cmd))
        .child(h_flex().id("ghp-copy").gap(6).items_center().self_start().h(26).px(10).rounded(7).bg(`${t.accent}33`).text_size(11.5).font_semibold().cursor_pointer()
          .on_click((_e, cx) => cx.write_to_clipboard(cmd)).child(icon("copy", t.foreground)).child(tr("auth.copy")))];
    } else if (auth) {
      // ponytail: the terminal opens in the current space, which may be another machine than the one gh runs on
      content = [header(""), v_flex().px(6).py(4).gap(8)
        .child(h_flex().gap(7).items_center().text_size(12).font_semibold().text_color(t.ansi3).child(icon("triangle-alert", t.ansi3, 14)).child(tr("auth.title")))
        .child(div().text_size(11.5).line_height("16px").whitespace_normal().text_color(t.muted).child(tr("auth.text")))
        .child(h_flex().id("ghp-login").gap(6).items_center().self_start().h(26).px(10).rounded(7).bg(`${t.accent}33`).text_size(11.5).font_semibold().cursor_pointer()
          .on_click(() => run("terminal.open", { argv: LOGIN, place: "down", name: tr("auth.terminal") })).child(icon("log-in", t.foreground)).child(tr("auth.login")))];
    } else if (d?.failed) {
      const limited = /rate limit/i.test(d.failed);
      content = [header(d.repo ?? ""), v_flex().px(6).py(4).gap(6)
        .child(h_flex().gap(7).items_center().text_size(12).font_semibold().text_color(t.ansi3).child(icon("triangle-alert", t.ansi3, 14))
          .child(limited ? tr("error.limited") : tr("error.readFailed")))
        .child(div().text_size(11.5).line_height("16px").whitespace_normal().text_color(t.muted).tooltip(d.failed)
          .child(limited ? tr("error.limitText") : d.failed))];
    } else content = [header(""), div().px(6).h(22).flex().items_center().text_size(11.5).text_color(t.dim).child(tr("loading"))];
    let card = null;
    if (view && this.hoverId) {
      const it = view.items.find((x) => `${view.p.number}-${x.n ?? x.title}` === this.hoverId);
      if (it) card = div().id("ghp-card").pr(8).on_hover((h, cx) => { this.cardHovered = h; if (!h) this.scheduleClose(cx); }).child(this.card(t, it, view.kinds, view.p));
    }
    const corner = Popup.new("ghp-popup", div().size(0)).absolute().top(0).left(0).anchor("top_right").when(Boolean(card), (el) => el.content(card));
    return v_flex().id("ghp-root").on_mouse_move((e) => dragOver(BLOCK, e)).size_full().min_h(0).rounded(13).overflow_hidden().bg(islandFill(t.chrome)).border_1().border_color(t.border).text_color(t.foreground)
      .px(10).pt(10).pb(6).gap(2)
      .children(content.map((el) => el.flex_none()))
      .when(Boolean(list), (el) => el.child(v_flex().id("ghp-list").flex_1().min_h(0).overflow_y_scroll()
        .on_scroll_wheel((_e, cx) => { if (this.hoverId) { this.hoverId = null; this.pointerRow = null; cx.notify(); } })
        .children(list.map((x) => x.flex_none()))))
      .when(Boolean(foot), (el) => el.child(foot.flex_none()))
      .child(corner);
  }
}
