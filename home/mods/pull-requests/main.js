import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, Popup } from "gpui-base";
import { exec, theme, spaces, panes, focused, shared, appHome, checking, readTextFile, writeTextFile, window, layout, run } from "herdr";
import { dragPress, dragOver } from "./drag.js";

const find = (node, id) => (node?.id === id ? node : (node?.children ?? []).map((c) => find(c, id)).find(Boolean));

// The Projet block's mod only runs while its block shows, so once hidden across a restart or a reload it can't
// show itself again. Hidden on a repo it knows has a project means exactly that: show it, it takes over from there.
// ponytail: a repo it never saw stays hidden until the next restart; add a gh-project heartbeat if that matters
async function wakeProject(url) {
  if (!find(layout(), "gh-project")?.hidden) return;
  const cfg = await readTextFile(`${appHome()}/mods/gh-project/config.json`).then(JSON.parse).catch(() => null);
  if (cfg?.known?.[url] === true) run("layout.show", { id: "gh-project" });
}

const islandFill = (c) => {
  const o = shared("islands.opacity");
  if (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  return c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0");
};

const REFRESH_MS = 60000;
const CI_LABEL = { queued: "CI en file d'attente", running: "CI en cours", failed: "CI en échec", expired: "CI expirée", passed: "CI validée", none: "Pas de CI" };
const REVIEW_LABEL = { approved: "Validée", waiting: "En attente", rejected: "Refusée", pending: "À valider", none: "" };

function ago(ms) {
  const min = Math.floor((Date.now() - ms) / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  if (min < 48 * 60) return `il y a ${Math.floor(min / 60)} h`;
  return `il y a ${Math.floor(min / 1440)} j`;
}

const COUNTER_W = 80; // "il y a 59 min": fixed so the repo name beside it doesn't shift as it changes
const hhmm = (ms) => new Date(ms).toTimeString().slice(0, 5);

const icon = (name, color, size = 12) => svg(`mods/pull-requests/${name}.svg`).size(size).flex_none().text_color(color);
const STATE_TOKEN = { working: "working", waiting: "blocked", done: "done", idle: "idle", queued: "ansi3", refresh: "dim", refreshing: "working", success: "ansi2", failed: "ansi1", warning: "ansi3", info: "accent", paused: "ansi3", stopped: "dim", offline: "dim", none: "dim" };
const stateIcon = (t, state, size = 12) => svg(`state-icons/${state}.svg`).size(size).flex_none().text_color(t[STATE_TOKEN[state]]);
const CI_STATE = { passed: "success", failed: "failed", expired: "failed", queued: "queued", running: "working", none: "none" };
const CI_STYLE = (t) => Object.fromEntries(Object.entries(CI_STATE).map(([ci, state]) => [ci, [stateIcon(t, state), t[STATE_TOKEN[state]]]]));
const RV_STYLE = (t) => ({
  approved: [stateIcon(t, "success"), t.ansi2, "Validé"], rejected: [stateIcon(t, "failed"), t.ansi1, "Refusé"], waiting: [stateIcon(t, "paused"), t.ansi3, "Attend l'auteur"],
  commented: [icon("pencil", t.accent), t.accent, "Commenté"], pending: [stateIcon(t, "idle"), t.dim, "Pas voté"],
});

const MERGE_LABEL = { merge: "Merge", squash: "Squash", rebase: "Rebase", rebaseMerge: "Semi-linéaire" };
const PYTHON = () => (window()?.platform === "windows" ? "python" : "python3");
const CONFIG_PATH = () => `${appHome()}/mods/pull-requests/config.json`;

const ACTION_PATCH = {
  "auto-on": { auto: true }, "auto-off": { auto: false, auto_by: "" },
  approve: { mine_state: "approved", rerequested: false }, reject: { mine_state: "rejected", rerequested: false }, reset: { mine_state: "pending" },
};

// An author's initial on a stable tone (same name, same color in the rows and the card).
const avatar = (t, who, size = 18) => {
  const tones = [t.ansi4, t.ansi5, t.ansi6, t.ansi2, t.ansi3];
  const w = (who ?? "?").trim(), c = tones[[...w].reduce((n, ch) => n + ch.charCodeAt(0), 0) % tones.length];
  return div().size(size).flex_none().rounded_full().bg(c + "26").text_color(c).text_size(size / 2 + 0.5).font_bold().flex().items_center().justify_center().child(w.slice(0, 1).toUpperCase());
};

const REVIEW_ORDER ={ pending: 1, waiting: 2, rejected: 3, approved: 4 };
const reviewRank = (p) => (p.rerequested ? 0 : REVIEW_ORDER[p.mine_state] ?? 5);

export default class PullRequests extends View {
  init(_props, cx) {
    this.key = null;
    this.data = null;
    this.loading = false;
    this.seq = 0;
    this.defaultMerge = "squash";
    this.scope = {};
    this.mergeChoice = {};
    if (checking()) return;
    cx.spawn(async (cx) => {
      try {
        const config = JSON.parse(await readTextFile(CONFIG_PATH()));
        this.defaultMerge = config.merge ?? this.defaultMerge;
        this.scope = config.scope ?? {};
        cx.notify();
      } catch {}
    });
    this.ensureTimer(cx);
  }

  ensureTimer(cx) {
    if (this.timerOn) return;
    this.timerOn = true;
    // Hidden window: no refresh; the render-time staleness check reloads as soon as it shows again.
    cx.timer.every(REFRESH_MS, (cx) => { if (window()?.visible === false) return; this.load(cx, true); cx.notify(); });
    // Redraws only when the "il y a" counter would read differently.
    cx.timer.every(10000, (cx) => { if (window()?.visible !== false && this.loadedAt && ago(this.loadedAt) !== this.agoShown) cx.notify(); });
  }

  context() {
    const s = spaces().find((x) => x.active);
    // The active space's shown tab only: panes() lists every space's panes.
    const f = focused();
    const all = panes().filter((p) => p.cwd && p.tab === f?.tab);
    const folder = (all.find((p) => p.focused) ?? all[0])?.cwd || s?.folder;
    return folder ? { folder, machine: s?.machine ?? null, space: s?.id ?? "" } : null;
  }

  // The focused terminal's folder counts: two terminals of one space can sit in different repos.
  keyOf(ctx) { return ctx ? `${ctx.machine ?? ""}|${ctx.space}|${ctx.folder}` : ""; }

  load(cx, force) {
    const ctx = this.context();
    const key = this.keyOf(ctx);
    if (this.loading && key === this.loadingKey && Date.now() - this.startedAt < 130000) return;
    if (!force && key === this.key) return;
    // Another folder or space: the old list goes, even on a timed refresh that lands right after the switch.
    const moved = key !== this.key;
    this.loadingKey = key;
    this.key = key;
    if (!force || moved) { this.data = null; this.error = null; this.loadedAt = null; }
    const seq = ++this.seq;
    this.loading = true;
    this.startedAt = Date.now();
    cx.spawn(async (cx) => {
      let data, url = null;
      try {
        if (!ctx) throw new Error("Pas de dossier");
        const remote = await exec("git", ["-C", ctx.folder, "remote", "get-url", "origin"], { on: ctx.machine, timeout: 20000 });
        if (remote.code !== 0) throw new Error("Pas de dépôt git");
        url = remote.stdout.trim();
        wakeProject(url);
        const r = await exec(PYTHON(), [`${appHome()}/bin/pr-status`, url], { timeout: 120000 });
        data = JSON.parse(r.stdout);
      } catch (e) { data = { error: String(e?.message ?? e), mine: [], review: [] }; }
      if (seq !== this.seq) return;
      this.remote = url;
      this.checkedAt = Date.now();
      // A failed refresh keeps the list it had (same space) and shows the error above it; the counter keeps the last success.
      this.error = data.error || null;
      if (!data.error) { this.data = data; this.loadedAt = this.checkedAt; }
      // No folder or no repo is an answer, not a failed refresh: nothing of the old list stays under it.
      else if (!force || !this.data || !url) { this.data = null; this.loadedAt = null; }
      this.loading = false;
      cx.notify();
    });
  }

  chip(t, text, color) {
    return div().flex_none().h(17).px(7).flex().items_center().rounded_full().bg(color + "1f").text_size(10.5).text_color(color).child(text);
  }

  hoverRow(id, hovered, cx) {
    if (hovered) this.pointerRow = id;
    else if (this.pointerRow === id) this.pointerRow = null;
    this.closeTask?.cancel();
    this.openTask?.cancel();
    if (!hovered) return this.scheduleClose(cx);
    if (this.hoverId === id) return;
    const show = (cx) => { this.hoverId = id; cx.notify(); };
    if (this.hoverId) show(cx);
    else this.openTask = cx.timer.after(400, show);
  }

  scheduleClose(cx) {
    this.closeTask?.cancel();
    this.closeTask = cx.timer.after(300, (cx) => {
      if (this.cardHovered) return;
      const next = this.pointerRow ?? null;
      if (next === this.hoverId) return;
      this.hoverId = next;
      cx.notify();
    });
  }

  closeCard(cx) {
    this.openTask?.cancel();
    this.closeTask?.cancel();
    this.openTask = cx.timer.after(400, (cx) => {
      if (!this.pointerRow) return;
      this.hoverId = this.pointerRow;
      cx.notify();
    });
    if (!this.hoverId) return;
    this.hoverId = null;
    this.cardHovered = false;
    cx.notify();
  }

  hoveredCard(t) {
    const d = this.data;
    const mine = d?.mine?.find((x) => x.id === this.hoverId);
    const p = mine ?? d?.review?.find((x) => x.id === this.hoverId);
    if (!p) return null;
    return div().id("pr-card").pr(8)
      .on_hover((h, cx) => { this.cardHovered = h; if (!h) this.scheduleClose(cx); }).child(this.card(t, p, Boolean(mine)));
  }

  mergeOf(p) {
    const methods = p.merges ?? [];
    return [this.mergeChoice[p.id], this.defaultMerge].find((m) => methods.includes(m)) ?? methods[0];
  }

  setDefaultMerge(cx, method) {
    this.defaultMerge = method;
    this.saveConfig(cx);
    cx.notify();
  }

  saveConfig(cx) {
    const config = { merge: this.defaultMerge, scope: this.scope };
    cx.spawn(async () => { try { await writeTextFile(CONFIG_PATH(), JSON.stringify(config, null, 2) + "\n"); } catch {} });
  }

  everyone(ctx) { return this.scope?.[ctx?.space] === "all"; }

  setScope(cx, all) {
    const space = this.context()?.space;
    if (!space) return;
    this.scope = { ...this.scope };
    if (all) this.scope[space] = "all"; else delete this.scope[space];
    this.saveConfig(cx);
    cx.notify();
  }

  mergePicker(t, p) {
    const methods = p.merges ?? [];
    const chosen = this.mergeOf(p);
    const option = (m) => div().id(`pr-merge-${p.id}-${m}`).h(18).px(7).flex().items_center().rounded(4).text_size(10.5)
      .when(m === chosen, (el) => el.bg(t.accent + "33").text_color(t.accent))
      .when(m !== chosen, (el) => el.text_color(t.dim).cursor_pointer().hover((s) => s.text_color(t.foreground))
        .on_click((_e, cx) => { this.mergeChoice[p.id] = m; cx.notify(); }))
      .child((MERGE_LABEL[m] ?? m).toLowerCase());
    const gh = this.data?.provider === "github";
    const rule = gh ? "Modes autorisés par le dépôt" : p.mergeRule ? `Modes autorisés par la règle de ${p.target}` : `Aucune règle sur ${p.target} : Azure accepte tous les modes`;
    return h_flex().gap(8).items_center().text_size(11).text_color(t.dim)
      .child(div().id(`pr-mode-${p.id}`).tooltip(rule).child("Mode"))
      .child(h_flex().gap(2).p(2).rounded(6).bg(t.foreground + "0d").children(methods.map((m) => option(m))))
      .child(div().flex_1())
      .child(chosen === this.defaultMerge
        ? div().text_size(10.5).text_color(t.dim).child("par défaut")
        : div().id(`pr-merge-default-${p.id}`).text_size(10.5).text_color(t.accent).cursor_pointer().hover((s) => s.underline())
          .tooltip(`${MERGE_LABEL[chosen] ?? chosen} deviendra le mode choisi d'office sur toutes les PR`).on_click((_e, cx) => this.setDefaultMerge(cx, chosen)).child("Définir par défaut"));
  }

  act(cx, p, action) {
    this.acting = `${p.id}:${action}`;
    this.confirm = null;
    this.actionError = null;
    cx.notify();
    cx.spawn(async (cx) => {
      let error;
      try {
        const method = action === "auto-on" || action === "complete" ? [this.mergeOf(p) ?? "", p.head ?? ""]
          : action === "approve" || action === "reject" ? ["", p.head ?? ""] : [];
        const r = await exec(PYTHON(), [`${appHome()}/bin/pr-status`, "--action", action, this.remote, String(p.id), ...method], { timeout: 120000 });
        error = JSON.parse(r.stdout).error;
      } catch (e) { error = String(e?.message ?? e); }
      this.acting = null;
      this.actionError = error ? { id: p.id, msg: error } : null;
      if (!error && this.data) {
        const patch = ACTION_PATCH[action];
        const apply = (list) => (patch ? list.map((x) => (x.id === p.id ? { ...x, ...patch } : x)) : list.filter((x) => x.id !== p.id));
        this.data = { ...this.data, mine: apply(this.data.mine), review: apply(this.data.review) };
      }
      if (!error) this.load(cx, true);
      cx.notify();
    });
  }

  button(t, key, label, color, onClick, disabledTip) {
    const el = div().id(key).h(26).px(11).flex().items_center().gap(6).rounded(7).text_size(11.5).font_semibold();
    if (disabledTip) return el.bg(t.dim + "1a").text_color(t.dim).cursor_not_allowed().tooltip(disabledTip).child(label);
    return el.bg(color + "26").text_color(color).cursor_pointer().hover((s) => s.bg(color + "40")).on_click((_e, cx) => onClick(cx)).child(label);
  }

  mergeBlocker(p) {
    if (p.ci === "failed") return "La CI est en échec";
    if (p.ci === "expired") return "La CI a expiré : relance-la";
    if (p.ci === "running") return "La CI est en cours";
    if (p.ci === "queued") return "La CI attend de démarrer";
    if (p.review !== "approved" && p.review !== "none") return "La PR n'est pas encore validée";
    return null;
  }

  statusChips(t, p, mine, inCard) {
    const vote = mine ? p.review : p.mine_state;
    const color = { approved: t.ansi2, waiting: t.ansi3, rejected: t.ansi1, pending: t.dim }[vote] ?? t.dim;
    const voteChip = !mine && p.rerequested ? this.chip(t, "Nouvelle review", t.ansi3) : REVIEW_LABEL[vote] ? this.chip(t, REVIEW_LABEL[vote], color) : null;
    const chips = [];
    if (p.auto && inCard) chips.push(this.chip(t, this.data?.provider === "github" ? "Auto-merge" : "Auto-complete", t.accent));
    if (p.conflicts) chips.push(this.chip(t, "Conflit", t.ansi1));
    if (p.comments?.length) chips.push(this.chip(t, h_flex().gap(3).items_center().child(icon("message-square", t.ansi3, 10)).child(inCard ? `${p.comments.length} non résolu${p.comments.length > 1 ? "s" : ""}` : `${p.comments.length}`), t.ansi3));
    if (p.draft) chips.push(this.chip(t, "Brouillon", t.dim));
    if (voteChip && (inCard || (!p.conflicts && !(mine && p.draft)))) chips.push(voteChip);
    return chips;
  }

  reviewActions(t, p) {
    const gh = this.data?.provider === "github";
    const busy = (action) => this.acting === `${p.id}:${action}`;
    const label = (action, text) => (busy(action) ? stateIcon(t, "working", 11) : text);
    return v_flex().gap(6)
      .child(h_flex().gap(8)
        .when(p.mine_state !== "approved", (el) => el.child(this.button(t, `pr-ok-${p.id}`, label("approve", "Approuver"), t.ansi2, (cx) => this.act(cx, p, "approve"))))
        .when(p.mine_state !== "rejected", (el) => el.child(this.button(t, `pr-ko-${p.id}`, label("reject", "Refuser"), t.ansi1, (cx) => this.act(cx, p, "reject"))))
        .when(!gh && p.mine_state !== "pending", (el) => el.child(this.button(t, `pr-reset-${p.id}`, label("reset", "Retirer mon vote"), t.dim, (cx) => this.act(cx, p, "reset")))))
      .when(this.actionError?.id === p.id, (el) => el.child(div().whitespace_normal().text_size(10.5).text_color(t.ansi1).child(this.actionError.msg)));
  }

  actions(t, p) {
    const gh = this.data?.provider === "github";
    const busy = (action) => this.acting === `${p.id}:${action}`;
    const spin = stateIcon(t, "working", 11);
    const autoAction = p.auto ? "auto-off" : "auto-on";
    const autoLabel = gh ? (p.auto ? "Annuler l'auto-merge" : "Auto-merge") : (p.auto ? "Annuler l'auto-complete" : "Auto-complete");
    const confirming = this.confirm?.id === p.id && Date.now() - this.confirm.at < 5000;
    const doneLabel = confirming ? "Confirmer ?" : gh ? "Merger" : "Compléter";
    return v_flex().gap(8)
      .when(!p.auto && (p.merges?.length ?? 0) > 0, (el) => el.child(this.mergePicker(t, p)))
      .when(p.auto && Boolean(p.auto_merge), (el) => el.child(h_flex().gap(4).items_center().text_size(10.5).text_color(t.dim)
        .child(gh ? "Auto-merge en" : "Auto-complete en").child(div().font_semibold().text_color(t.accent).child(MERGE_LABEL[p.auto_merge] ?? p.auto_merge))))
      .child(h_flex().gap(8)
        .child(this.button(t, `pr-auto-${p.id}`, busy(autoAction) ? spin : autoLabel, p.auto ? t.ansi1 : t.accent, (cx) => this.act(cx, p, autoAction)))
        .child(this.button(t, `pr-done-${p.id}`, busy("complete") ? spin : doneLabel, confirming ? t.ansi1 : t.ansi2, (cx) => {
          if (this.confirm?.id === p.id && Date.now() - this.confirm.at < 5000) return this.act(cx, p, "complete");
          this.confirm = { id: p.id, at: Date.now() };
          cx.notify();
        }, this.mergeBlocker(p))))
      .when(this.actionError?.id === p.id, (el) => el.child(div().whitespace_normal().text_size(10.5).text_color(t.ansi1).child(this.actionError.msg)));
  }

  card(t, p, mine) {
    const mono = "JetBrainsMono Nerd Font";
    const line = (glyph, color, name, right, who, rightMono) => h_flex().gap(8).items_center().min_h(20)
      .child(div().w(14).flex_none().text_size(12).font_bold().text_color(color).child(glyph))
      .when(Boolean(who), (el) => el.child(avatar(t, who)))
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.foreground).child(name))
      .when(Boolean(right), (el) => el.child(div().flex_none().max_w(150).truncate().text_size(11).text_color(t.dim).when(Boolean(rightMono), (el) => el.font_family(mono)).child(right)));
    const section = (label, summary, color, rows, empty) => v_flex().gap(3)
      .child(h_flex().items_center().justify_between()
        .child(div().text_size(10.5).font_semibold().text_color(t.dim).child(label))
        .child(div().text_size(11).font_semibold().text_color(color).child(summary)))
      .children(rows.length ? rows : [div().text_size(11.5).text_color(t.dim).child(empty)]);
    const ci = CI_STYLE(t)[p.ci] ?? CI_STYLE(t).none;
    const voters = (p.reviewers ?? []).filter((r) => r.state === "approved").length;
    const badge = this.chip(t, mine ? "Ma PR" : p.requested ? "Relecture demandée" : "PR d'un autre", mine ? t.accent : p.requested ? t.ansi3 : t.dim);
    const chips = this.statusChips(t, p, mine, true);
    return v_flex().w(360).p(14).gap(10).rounded(14).bg(t.popover).border_1().border_color(t.border).shadow_lg().text_color(t.foreground)
      .child(v_flex().gap(6)
        .child(h_flex().gap(6).items_center()
          .when(mine, (el) => el.child(badge).child(div().flex_1().min_w(0).truncate().font_family(mono).text_size(11).text_color(t.dim).child(`#${p.id} · ${p.branch} → ${p.target ?? ""}`)))
          .when(!mine, (el) => el.child(avatar(t, p.author)).child(div().max_w(110).truncate().text_size(11).text_color(t.muted).child(p.author ?? ""))
            .child(div().font_family(mono).text_size(11).text_color(t.dim).child(`#${p.id}`)).child(badge)))
        .child(div().whitespace_normal().text_size(14).font_semibold().line_height(1.35).child(p.title))
        .when(chips.length > 0 || Boolean(p.created), (el) => el.child(h_flex().gap(5).items_center().flex_wrap()
          .when(Boolean(p.created), (el) => el.child(div().text_size(11).text_color(t.dim).child(ago(Date.parse(p.created)))))
          .children(chips)))
        .when(p.auto && Boolean(p.auto_by), (el) => el.child(div().text_size(10.5).text_color(t.accent).child(`${this.data?.provider === "github" ? "Auto-merge" : "Auto-complete"} activé par ${p.auto_by}`)))
        .when(!mine, (el) => el.child(div().truncate().font_family(mono).text_size(11).text_color(t.dim).child(`${p.branch} → ${p.target ?? ""}`))))
      
      .child(section("CI", CI_LABEL[p.ci] ?? CI_LABEL.none, ci[1],
        (p.checks ?? []).map((c, i) => {
          const row = line(...(CI_STYLE(t)[c.state] ?? CI_STYLE(t).none), c.name, c.state === "expired" ? "Expirée" : null);
          if (!c.url) return row;
          return div().id(`pr-check-${p.id}-${i}`).mx(-4).px(4).rounded(5).cursor_pointer().hover((s) => s.bg(t.hover))
            .tooltip("Ouvrir ce build").on_click((_e, cx) => cx.open_url(c.url)).child(row);
        }), "Aucun build"))
      
      .child(section("Relecteurs", `${voters}/${(p.reviewers ?? []).length} validé${voters > 1 ? "s" : ""}`, voters ? t.ansi2 : t.dim,
        (p.reviewers ?? []).map((r) => { const [glyph, color, label] = RV_STYLE(t)[r.state] ?? RV_STYLE(t).pending; return line(glyph, color, r.name, `${r.required ? "requis" : "facultatif"} · ${label.toLowerCase()}`, mine ? r.name : null); }), "Aucun relecteur"))
      .when(Boolean(p.comments?.length), (el) => el.child(section("Commentaires", `${p.comments.length} non résolu${p.comments.length > 1 ? "s" : ""}`, t.ansi3,
        p.comments.slice(0, 3).map((c) => line(icon("message-square", t.ansi3), t.ansi3, c.author ? `${c.author} : ${c.text}` : c.text, c.file ?? "", null, true)), "")))
      .when((mine || p.admin) && !p.draft, (el) => el.child(this.actions(t, p)))
      .when(!mine, (el) => el.child(h_flex().items_center().justify_between()
        .child(div().text_size(10.5).font_semibold().text_color(t.dim).child("Ton vote"))
        .child(div().text_size(11).font_semibold().text_color({ approved: t.ansi2, rejected: t.ansi1, waiting: t.ansi3 }[p.mine_state] ?? t.dim)
          .child({ approved: "approuvé", rejected: "refusé", waiting: "en attente de l'auteur" }[p.mine_state] ?? "pas encore voté")))
        .child(this.reviewActions(t, p)));
  }

  // One 26 px line per PR: CI state, #id, title, then what needs attention as icons; the card holds the detail.
  row(t, p, mine) {
    const mark = (key, tip, child) => div().id(`pr-${key}-${p.id}`).flex_none().flex().items_center().tooltip(tip).child(child);
    const vote = mine ? p.review : p.mine_state;
    const voted = { approved: ["success", mine ? "Validée" : "Tu as validé"], rejected: ["failed", mine ? "Refusée" : "Tu as refusé"],
      waiting: ["paused", mine ? "En attente" : "Tu attends l'auteur"], pending: ["idle", "Relecture en attente"] }[vote];
    const marks = [];
    if (p.conflicts) marks.push(mark("conf", "Conflit avec la branche cible", icon("triangle-alert", t.ansi1, 13)));
    if (p.comments?.length) marks.push(mark("com", `${p.comments.length} commentaire${p.comments.length > 1 ? "s" : ""} non résolu${p.comments.length > 1 ? "s" : ""}`,
      h_flex().gap(2).items_center().text_size(10.5).text_color(t.ansi3).child(icon("message-square", t.ansi3, 12)).child(String(p.comments.length))));
    if (mine && p.auto) marks.push(mark("auto", this.data?.provider === "github" ? "Auto-merge actif" : "Auto-complete actif", icon("git-merge", t.accent, 13)));
    if (!mine && p.rerequested) marks.push(mark("new", "Nouveaux commits depuis ton vote",
      div().h(15).px(5).flex().items_center().rounded_full().bg(t.ansi3 + "1f").text_size(9.5).text_color(t.ansi3).child("nouv.")));
    if (!mine && p.requested && p.mine_state === "pending") marks.push(mark("ask", "Ta relecture est demandée", icon("eye", t.ansi3, 13)));
    else if (voted && !(mine && p.draft)) marks.push(mark("vote", voted[1], stateIcon(t, voted[0], 13)));
    if (!mine && p.author) marks.push(mark("who", p.author, avatar(t, p.author, 16)));
    return h_flex().id(`pr-${mine ? "m" : "r"}-${p.id}`).on_hover((h, cx) => this.hoverRow(p.id, h, cx)).h(26).px(6).gap(7).items_center().rounded(7).cursor_pointer()
      .hover((s) => s.bg(t.hover)).on_click((_e, cx) => cx.open_url(p.url))
      .child(div().id(`pr-ci-${p.id}`).tooltip(CI_LABEL[p.ci] ?? CI_LABEL.none).flex_none().flex().items_center()
        .child(stateIcon(t, CI_STATE[p.ci] ?? "none", 10)))
      .child(div().flex_none().font_family("JetBrainsMono Nerd Font").text_size(10.5).text_color(t.dim).child(`#${p.id}`))
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(p.draft ? t.dim : t.foreground).when(Boolean(p.draft), (el) => el.italic()).child(p.title))
      .child(h_flex().flex_none().gap(5).items_center().children(marks));
  }

  // No folder or repo: a quiet hint. Otherwise a card: amber for GitHub's rate limit (it comes back alone), red for the rest.
  errorCard(t, msg, stale) {
    if (msg.startsWith("Pas de")) return h_flex().px(6).py(8).gap(6).items_center().text_size(11.5).text_color(t.dim).child(icon("git-pull-request", t.dim)).child(msg);
    const limit = /limite|rate limit/i.test(msg);
    const color = limit ? t.ansi3 : t.ansi1;
    return h_flex().mx(2).my(4).p(8).gap(8).items_start().rounded(8).bg(color + "14").border_1().border_color(color + "40")
      .child(div().mt(1).child(icon(limit ? "clock" : "triangle-alert", color, 13)))
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(div().text_size(11.5).font_semibold().text_color(color).child(limit ? "GitHub en pause" : "Actualisation impossible"))
        .child(div().text_size(11).text_color(t.muted).child(limit ? "Limite d'API atteinte, nouvel essai automatique chaque minute." : msg))
        .when(stale, (el) => el.child(div().text_size(10.5).text_color(t.dim).child(`Liste affichée : ${ago(this.loadedAt)}`))));
  }

  render(cx) {
    const t = theme();
    this.ensureTimer(cx);
    const now = this.keyOf(this.context());
    const stuck = !this.data && !this.error && Date.now() - (this.startedAt ?? 0) > 30000;
    const stale = this.key && Date.now() - (this.checkedAt ?? 0) > REFRESH_MS * 1.5 && (!this.loading || Date.now() - (this.startedAt ?? 0) > 150000);
    if (stale) this.load(cx, true);
    if ((now !== this.key && now !== this.scheduled) || stuck) { this.scheduled = now; if (stuck && !this.loading) this.key = null; this.load(cx, false); }
    const d = this.data;
    this.agoShown = this.loadedAt && ago(this.loadedAt);
    const title = (text, n, mineSection) => h_flex().h(22).mt(4).px(6).items_center().gap(6).text_size(10.5).font_bold()
      .text_color(mineSection ? t.accent : t.dim).child(text.toUpperCase())
      .child(div().px(6).rounded_full().text_size(10.5).bg((mineSection ? t.accent + "26" : t.foreground + "14"))
        .text_color(mineSection ? t.accent : t.muted).child(String(n)));
    const body = [];
    if (this.error) body.push(this.errorCard(t, this.error, Boolean(d)));
    if (d) {
      body.push(title("Mes PR", d.mine.length, true));
      if (!d.mine.length) body.push(div().px(6).text_size(11.5).text_color(t.dim).child("Aucune PR ouverte"));
      body.push(...d.mine.map((p) => this.row(t, p, true)));
      const all = this.everyone(this.context());
      const review = all ? d.review : d.review.filter((p) => p.requested);
      const scopeOption = (label, value, tip) => div().id(`pr-scope-${value}`).h(17).px(6).flex().items_center().rounded(4).text_size(10)
        .when(all === value, (el) => el.bg(t.accent + "33").text_color(t.accent))
        .when(all !== value, (el) => el.text_color(t.dim).cursor_pointer().hover((s) => s.text_color(t.foreground)).on_click((_e, cx) => this.setScope(cx, value)))
        .tooltip(tip).child(label);
      body.push(div().h(1).mx(6).my(6).bg(t.foreground + "14"));
      body.push(h_flex().items_center().justify_between().child(title(all ? "Autres PR" : "À relire", review.length, false))
        .child(h_flex().gap(2).p(1).mr(2).mt(4).rounded(6).bg(t.foreground + "0d")
          .child(scopeOption("Assignées", false, "Seulement les PR où ta relecture est demandée, pour ce space"))
          .child(scopeOption("Toutes", true, "Toutes les PR ouvertes du dépôt, pour ce space"))));
      if (!review.length) body.push(div().px(6).text_size(11.5).text_color(t.dim).child("Rien à relire"));
      body.push(...[...review].sort((a, b) => reviewRank(a) - reviewRank(b) || b.id - a.id).map((p) => this.row(t, p, false)));
    } else if (!this.error) body.push(div().px(6).text_size(11.5).text_color(t.dim).child("Chargement…"));
    const card = this.hoveredCard(t);
    const corner = Popup.new("pr-popup", div().size(0)).absolute().top(0)
      .left(0).anchor("top_right")
      .when(Boolean(card), (el) => el.content(card));
    return v_flex().id("pr-root").on_mouse_move((e) => dragOver("pull-requests", e)).size_full().min_h(0).rounded(13).overflow_hidden().bg(islandFill(t.chrome)).border_1().border_color(t.border).px(10).pt(10).pb(6).gap(4).text_color(t.foreground)
      .child(h_flex().px(4).h(20).items_center().gap(8).cursor_grab().on_mouse_down("left", (e) => dragPress("pull-requests", "Pull requests", e))
        .child(div().text_size(13).font_bold().child("Pull requests"))
        .child(div().flex_1().min_w(0).truncate().font_family("JetBrainsMono Nerd Font").text_size(11).text_color(t.dim).child(d?.repo ?? ""))
        .when(Boolean(this.loadedAt), (el) => el.child(div().id("pr-updated").flex_none().w(COUNTER_W).flex().justify_end().font_family("JetBrainsMono Nerd Font").text_size(10).text_color(this.error ? t.ansi3 : t.dim)
          .tooltip(`Liste du ${hhmm(this.loadedAt)}${this.error ? ` · échec à ${hhmm(this.checkedAt)}` : ""}`).child(ago(this.loadedAt))))
        .child(div().id("pr-refresh").px(4).cursor_pointer().text_size(12).text_color(t.dim).hover((s) => s.text_color(t.foreground))
          .on_click((_e, cx) => { this.load(cx, true); cx.notify(); }).child(this.loading ? stateIcon(t, "refreshing") : svg("state-icons/refresh.svg").size(12).flex_none())))
      .child(v_flex().id("pr-body").flex_1().min_h(0).overflow_y_scroll().justify_start().on_scroll_wheel((_e, cx) => this.closeCard(cx)).children(body.map((el) => el.flex_none())))
      .child(corner);
  }
}
