import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, Popup } from "gpui-base";
import { exec, theme, spaces, panes, shared, appHome, checking, layout, readTextFile, writeTextFile, window } from "herdr";

const islandFill = (c) => {
  const o = seeThroughOpacity() ?? shared("islands.opacity");
  if (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  return c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0");
};

function seeThroughOpacity() {
  const s = shared("backgrounds.seeThrough");
  if (!s || typeof s !== "object" || s.layout !== shared("layout")) return null;
  const root = layout();
  if (!root || typeof root.background !== "object" || typeof root.background?.image !== "string") return null;
  const o = Number(s.opacity);
  return Number.isFinite(o) && o < 1 ? Math.max(0, o) : null;
}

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

const icon = (name, color, size = 12) => svg(`mods/pull-requests/${name}.svg`).size(size).flex_none().text_color(color);
const CI_STYLE = (t) => ({ passed: [icon("check", t.ansi2), t.ansi2], failed: [icon("x", t.ansi1), t.ansi1], expired: [icon("x", t.ansi1), t.ansi1], queued: [icon("clock", t.ansi3), t.ansi3], running: [svg("mods/pull-requests/loader-circle.svg").size(12).flex_none().text_color(t.ansi3).spin(900), t.ansi3], none: [icon("minus", t.dim), t.dim] });
const RV_STYLE = (t) => ({
  approved: [icon("check", t.ansi2), t.ansi2, "Validé"], rejected: [icon("x", t.ansi1), t.ansi1, "Refusé"], waiting: [icon("pause", t.ansi3), t.ansi3, "Attend l'auteur"],
  commented: [icon("pencil", t.accent), t.accent, "Commenté"], pending: [icon("circle", t.dim), t.dim, "Pas voté"],
});

const MERGE_LABEL = { merge: "Merge", squash: "Squash", rebase: "Rebase", rebaseMerge: "Semi-linéaire" };
const PYTHON = () => (window()?.platform === "windows" ? "python" : "python3");
const CONFIG_PATH = () => `${appHome()}/mods/pull-requests/config.json`;

const ACTION_PATCH = {
  "auto-on": { auto: true }, "auto-off": { auto: false, auto_by: "" },
  approve: { mine_state: "approved", rerequested: false }, reject: { mine_state: "rejected", rerequested: false }, reset: { mine_state: "pending" },
};

const REVIEW_ORDER ={ pending: 1, waiting: 2, rejected: 3, approved: 4 };
const reviewRank = (p) => (p.rerequested ? 0 : REVIEW_ORDER[p.mine_state] ?? 5);

export default class PullRequests extends View {
  init(_props, cx) {
    this.onRight = true;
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
    cx.timer.every(REFRESH_MS, (cx) => { this.load(cx, true); cx.notify(); });
  }

  context() {
    const s = spaces().find((x) => x.active);
    const all = panes().filter((p) => p.cwd);
    const folder = (all.find((p) => p.focused) ?? all[0])?.cwd || s?.folder;
    return folder ? { folder, machine: s?.machine ?? null, space: s?.id ?? "" } : null;
  }

  keyOf(ctx) { return ctx ? `${ctx.machine ?? ""}|${ctx.space}` : ""; }

  load(cx, force) {
    const ctx = this.context();
    const key = this.keyOf(ctx);
    if (!force && key === this.key) return;
    this.key = key;
    if (!force) this.data = null;
    const seq = ++this.seq;
    this.loading = true;
    this.startedAt = Date.now();
    cx.spawn(async (cx) => {
      let data;
      try {
        if (!ctx) throw new Error("Pas de dossier");
        const remote = await exec("git", ["-C", ctx.folder, "remote", "get-url", "origin"], { on: ctx.machine, timeout: 20000 });
        if (remote.code !== 0) throw new Error("Pas de dépôt git");
        this.remote = remote.stdout.trim();
        const r = await exec(PYTHON(), [`${appHome()}/bin/pr-status`, remote.stdout.trim()], { timeout: 120000 });
        data = JSON.parse(r.stdout);
      } catch (e) { data = { error: String(e?.message ?? e), mine: [], review: [] }; }
      if (seq !== this.seq) return;
      this.data = data;
      this.loadedAt = Date.now();
      this.loading = false;
      cx.notify();
    });
  }

  locate(bounds, cx) {
    let width;
    try { width = window.viewport_size()?.width; } catch { return; }
    const onRight = bounds.x + bounds.width / 2 > width / 2;
    if (!width || onRight === this.onRight) return;
    this.onRight = onRight;
    cx.notify();
  }

  dot(t, color, key, spin) {
    const el = spin
      ? svg("mods/pull-requests/loader-circle.svg").size(11).flex_none().text_color(color).spin(900)
      : div().size(8).flex_none().rounded(4).bg(color);
    return div().id(key).size(12).flex_none().flex().items_center().justify_center().child(el);
  }

  chip(t, text, color) {
    return div().flex_none().h(17).px(7).flex().items_center().rounded_full().bg(color + "1f").text_size(10.5).text_color(color).child(text);
  }

  ciDot(t, p, key) {
    if (p.ci === "queued") return div().id(key).size(12).flex_none().flex().items_center().justify_center().child(icon("clock", t.ansi3, 11));
    const color = { running: t.ansi3, failed: t.ansi1, expired: t.ansi1, passed: t.ansi2 }[p.ci] ?? t.dim;
    return this.dot(t, color, key, p.ci === "running");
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
    return div().id("pr-card").when(this.onRight, (el) => el.pr(8)).when(!this.onRight, (el) => el.pl(8))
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
        const method = action === "auto-on" || action === "complete" ? [this.mergeOf(p)].filter(Boolean) : [];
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
    const spin = () => svg("mods/pull-requests/loader-circle.svg").size(11).text_color(t.dim).spin(900);
    const label = (action, text) => (busy(action) ? spin() : text);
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
    const spin = svg("mods/pull-requests/loader-circle.svg").size(11).text_color(t.dim).spin(900);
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
          if (confirming) return this.act(cx, p, "complete");
          this.confirm = { id: p.id, at: Date.now() };
          cx.notify();
        }, this.mergeBlocker(p))))
      .when(this.actionError?.id === p.id, (el) => el.child(div().whitespace_normal().text_size(10.5).text_color(t.ansi1).child(this.actionError.msg)));
  }

  card(t, p, mine) {
    const mono = "JetBrainsMono Nerd Font";
    const tones = [t.ansi4, t.ansi5, t.ansi6, t.ansi2, t.ansi3];
    const avatar = (who) => { const w = (who ?? "?").trim(), c = tones[[...w].reduce((n, ch) => n + ch.charCodeAt(0), 0) % tones.length];
      return div().size(18).flex_none().rounded_full().bg(c + "26").text_color(c).text_size(9.5).font_bold().flex().items_center().justify_center().child(w.slice(0, 1).toUpperCase()); };
    const line = (glyph, color, name, right, who, rightMono) => h_flex().gap(8).items_center().min_h(20)
      .child(div().w(14).flex_none().text_size(12).font_bold().text_color(color).child(glyph))
      .when(Boolean(who), (el) => el.child(avatar(who)))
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
          .when(!mine, (el) => el.child(avatar(p.author)).child(div().max_w(110).truncate().text_size(11).text_color(t.muted).child(p.author ?? ""))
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

  // Two-line rows: a 22 px state disc, the title, then #id, author and status chips.
  rowMeta(t, p, mine) {
    const chips = this.statusChips(t, p, mine, true);
    if (["failed", "expired"].includes(p.ci)) chips.unshift(this.chip(t, CI_LABEL[p.ci] ?? p.ci, CI_STYLE(t)[p.ci][1]));
    return h_flex().mt(3).gap(5).items_center().flex_wrap().text_size(11).text_color(t.dim)
      .child(div().font_family("JetBrainsMono Nerd Font").child(`#${p.id}`))
      .when(!mine && Boolean(p.author), (el) => el.child(div().max_w(90).truncate().child(p.author.split(" ")[0])))
      .children(chips);
  }

  rowShell(t, p, id, mine, lead) {
    return h_flex().id(id).on_hover((h, cx) => this.hoverRow(p.id, h, cx)).px(8).py(8).gap(10).items_start().rounded(9).cursor_pointer()
      .when(mine, (el) => el.border_1().border_color(p.auto ? t.accent + "40" : t.foreground + "14").when(p.auto, (el) => el.bg(t.accent + "14")))
      .hover((s) => s.bg(mine ? t.accent + "1f" : t.hover))
      .on_click((_e, cx) => cx.open_url(p.url))
      .child(lead)
      .child(v_flex().flex_1().min_w(0)
        .child(div().truncate().text_size(12.5).font_medium().text_color(t.foreground).child(p.title))
        .child(this.rowMeta(t, p, mine)));
  }

  mineRow(t, p) {
    const [glyph, color] = CI_STYLE(t)[p.ci] ?? CI_STYLE(t).none;
    return this.rowShell(t, p, `pr-m-${p.id}`, true,
      div().id(`pr-mci-${p.id}`).tooltip(CI_LABEL[p.ci] ?? CI_LABEL.none).size(22).flex_none().rounded_full().bg(color + "1f").flex().items_center().justify_center().child(glyph));
  }

  reviewRow(t, p) {
    const [glyph, color] = CI_STYLE(t)[p.ci] ?? CI_STYLE(t).none;
    return this.rowShell(t, p, `pr-r-${p.id}`, false,
      div().id(`pr-rci-${p.id}`).size(22).flex_none().rounded_full().bg(color + "1f").flex().items_center().justify_center()
        .tooltip(CI_LABEL[p.ci] ?? CI_LABEL.none).child(glyph));
  }

  render(cx) {
    const t = theme();
    this.ensureTimer(cx);
    const now = this.keyOf(this.context());
    const stuck = !this.data && Date.now() - (this.startedAt ?? 0) > 30000;
    const stale = this.key && Date.now() - (this.loadedAt ?? 0) > REFRESH_MS * 1.5 && (!this.loading || Date.now() - (this.startedAt ?? 0) > 150000);
    if (stale) this.load(cx, true);
    if ((now !== this.key && now !== this.scheduled) || stuck) { this.scheduled = now; if (stuck) this.key = null; this.load(cx, false); }
    const d = this.data;
    const title = (text, n, mineSection) => h_flex().h(20).mt(10).mb(4).px(4).items_center().gap(8).text_size(12).font_bold()
      .text_color(mineSection ? t.accent : t.foreground)
      .child(icon(mineSection ? "git-pull-request" : "eye", mineSection ? t.accent : t.muted, 13)).child(text)
      .child(div().px(7).rounded_full().text_size(10.5).bg((mineSection ? t.accent + "26" : t.foreground + "14"))
        .text_color(mineSection ? t.accent : t.muted).child(String(n)));
    const body = [];
    if (d?.error) body.push(div().px(6).text_size(11.5).text_color(d.error.startsWith("Pas de") ? t.dim : t.ansi1).child(d.error));
    else if (d) {
      body.push(title("Mes PR", d.mine.length, true));
      if (!d.mine.length) body.push(div().px(6).text_size(11.5).text_color(t.dim).child("Aucune PR ouverte"));
      body.push(...d.mine.map((p, i) => this.mineRow(t, p).when(i > 0, (el) => el.mt(4))));
      const all = this.everyone(this.context());
      const review = all ? d.review : d.review.filter((p) => p.requested);
      const scopeOption = (label, value, tip) => div().id(`pr-scope-${value}`).h(17).px(6).flex().items_center().rounded(4).text_size(10)
        .when(all === value, (el) => el.bg(t.accent + "33").text_color(t.accent))
        .when(all !== value, (el) => el.text_color(t.dim).cursor_pointer().hover((s) => s.text_color(t.foreground)).on_click((_e, cx) => this.setScope(cx, value)))
        .tooltip(tip).child(label);
      body.push(div().h(1).mx(4).mt(12).bg(t.foreground + "14"));
      body.push(h_flex().items_center().justify_between().child(title(all ? "Autres PR" : "À relire", review.length, false))
        .child(h_flex().gap(2).p(2).mr(4).mt(6).rounded(6).bg(t.foreground + "0d")
          .child(scopeOption("Assignées", false, "Seulement les PR où ta relecture est demandée, pour ce space"))
          .child(scopeOption("Toutes", true, "Toutes les PR ouvertes du dépôt, pour ce space"))));
      if (!review.length) body.push(div().px(6).text_size(11.5).text_color(t.dim).child("Rien à relire"));
      body.push(...[...review].sort((a, b) => reviewRank(a) - reviewRank(b) || b.id - a.id).map((p) => this.reviewRow(t, p)));
    } else body.push(div().px(6).text_size(11.5).text_color(t.dim).child("Chargement…"));
    const card = this.hoveredCard(t);
    const corner = Popup.new("pr-popup", div().size(0)).absolute().top(0)
      .when(this.onRight, (el) => el.left(0).anchor("top_right")).when(!this.onRight, (el) => el.right(0).anchor("top_left"))
      .when(Boolean(card), (el) => el.content(card));
    return v_flex().id("pr-root").size_full().min_h(0).on_mouse_move((e, cx) => this.locate(e.bounds, cx)).rounded(13).overflow_hidden().bg(islandFill(t.chrome)).border_1().border_color(t.border).px(10).pt(10).pb(6).gap(4).text_color(t.foreground)
      .child(h_flex().px(4).h(20).items_center().gap(8)
        .child(div().text_size(13).font_bold().child("Pull requests"))
        .child(div().flex_1().min_w(0).truncate().font_family("JetBrainsMono Nerd Font").text_size(11).text_color(t.dim).child(d?.repo ?? ""))
        .when(Boolean(this.loadedAt), (el) => el.child(div().id("pr-updated").flex_none().text_size(10).text_color(t.dim)
          .tooltip(`Mis à jour à ${new Date(this.loadedAt).toTimeString().slice(0, 5)}`).child(ago(this.loadedAt))))
        .child(div().id("pr-refresh").px(4).cursor_pointer().text_size(12).text_color(t.dim).hover((s) => s.text_color(t.foreground))
          .on_click((_e, cx) => { this.load(cx, true); cx.notify(); }).child(this.loading ? svg("mods/pull-requests/loader-circle.svg").size(12).text_color(t.working).spin(900) : icon("refresh", t.dim))))
      .child(v_flex().id("pr-body").flex_1().min_h(0).overflow_y_scroll().justify_start().on_scroll_wheel((_e, cx) => this.closeCard(cx)).children(body.map((el) => el.flex_none())))
      .child(corner);
  }
}
