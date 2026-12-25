import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, appHome, run, shared, readTextFile, writeTextFile } from "herdr";
import { t } from "./i18n.js";
import { closeDialog } from "./dialog.js";
import { MOD_ICON, readJson, lastLine, loc, doctorMod, supported } from "./setup.js";
import { runFile, dead, SETTINGS_CMD, reachable, failure, repoName } from "./herd.js";

// Volchan's Herd's Mods section: the optional mods' catalogue, their install (followed through .setup-run.json) and
// each installed mod's settings.

/** @typedef {import("./main.js").default} VolchanHerd */
/** @typedef {import("./herd.js").Theme} Theme */
/** @typedef {import("./herd.js").Element} Element */
/** @typedef {import("./herd.js").Context} Context */
/** @typedef {import("./herd.js").SetupRun} SetupRun */
/** @typedef {import("./herd.js").SetupAnswers} SetupAnswers */
/** @typedef {import("./main.js").Model} Model */
/** @typedef {import("./main.js").SectionView} SectionView */
/** @typedef {import("./main.js").HeadState} HeadState */
/** @typedef {import("./main.js").StateMark} StateMark */

/** A mod's answer: install it, later, never. @typedef {"add" | "later" | "never"} ModChoice */
/**
 * A catalogue mod as the Mods section shows it.
 * @typedef {Omit<import("./herd.js").CatalogueMod, "needs"> & { label: string, desc: string, installed: boolean, missing: string[], needs: { label: string, ok: boolean | null }[], choice: ModChoice, recorded: ModChoice | null, pending: boolean, repo: string }} ModRow
 */
/** A mod's install result. @typedef {{ ok: boolean, error?: string }} ModResult */
/**
 * The Mods section's fields on the view.
 * @typedef {object} ModsState
 * @property {Record<string, ModChoice>} choice the answers given in this window
 * @property {string[]} queue the mods of the run shown
 * @property {Record<string, ModResult>} results
 * @property {Set<string>} fresh the mods installed in this window
 * @property {boolean | null} busy a run is under way
 * @property {SetupRun} [run]
 * @property {string} [step]
 * @property {string | null} [current]
 * @property {Set<string>} [fetched]
 * @property {boolean} [polling]
 */
/** A row of "Mod settings". @typedef {{ id: string, label: string, text: string, off?: boolean, todo?: boolean, here?: boolean, go?: (cx: Context) => void }} SettingsRow */

// Mixed into VolchanHerd (main.js): `this` is the view.
export default {
  /** @this {VolchanHerd} @returns {ModRow[]} the catalogue mods that run here */
  mods() {
    const doc = this.doctor, ans = this.local?.answers ?? {};
    return this.catalogue.filter((m) => supported(m, doc)).map((m) => {
      const d = doctorMod(doc, m.id), missing = d?.missing ?? [];
      const installed = Boolean(d?.installed) || this.results[m.id]?.ok === true;
      /** @type {ModChoice | null} */
      let recorded = null;
      if ((ans.never ?? []).includes(m.id)) recorded = "never";
      else if ((ans.later ?? []).includes(m.id)) recorded = "later";
      const choice = this.choice[m.id] ?? recorded ?? /** @type {ModChoice} */ (missing.length ? "later" : "add");
      const needs = (m.needs ?? []).map((alts) => ({ label: alts.join(t("mods.or")), ok: doc ? !missing.includes(alts.join(" or ")) : null }));
      // Still to decide, as the rail's mark counts it: never offered, or put off; never the refused ones.
      const pending = this.local?.role === "install" && !installed && recorded !== "never" && (recorded === "later" || !(ans.known ?? ans.skip ?? []).includes(m.id));
      return { ...m, label: loc(m, "label") ?? m.id, desc: loc(m, "desc") ?? "", installed, missing, needs, choice, recorded, pending, repo: repoName(this.origins[m.id]?.repo) };
    });
  },

  // Plus tard and Jamais are recorded at once (no reinstall); Installer waits for the footer's button.
  /** @this {VolchanHerd} @param {ModRow} m @param {ModChoice} c @param {Context} cx @returns {void} */
  answer(m, c, cx) {
    this.choice[m.id] = c;
    cx.notify();
    if (c === "add" || this.local?.role !== "install" || m.recorded === c) return;
    cx.spawn(async (cx) => {
      await this.setupRun([c === "never" ? "--never" : "--later", m.id]).catch(() => /** @type {null} */ (null));
      const answers = /** @type {SetupAnswers | null} */ (await readJson(`${appHome()}/setup.json`));
      this.local = { ...this.local, answers: answers ?? this.local.answers };
      cx.notify();
    });
  },

  /** @this {VolchanHerd} @param {string[]} ids @param {Context} cx @param {string[]} [extra] more configure.py arguments @returns {void} */
  install(ids, cx, extra = []) {
    if (this.busy || !ids.length) return;
    this.follow({ mods: ids, state: "running", step: "start", at: Date.now() / 1000 }, cx);
    cx.spawn(async (cx) => {
      const r = await this.setupRun(["--add", ids.join(","), ...extra, "--progress", "--detach"]).catch(failure);
      if (r.code !== 0) { this.follow({ mods: ids, state: "failed", error: lastLine(r) }, cx); this.finish(cx); }
    });
  },

  // The view of a run: its mods under way together, then all done or all failed together.
  /** @this {VolchanHerd} @param {SetupRun} run @param {Context} cx @returns {void} */
  follow(run, cx) {
    if (dead(run)) run = { ...run, state: "failed", error: t("progress.interrupted") };
    this.run = run;
    this.queue = run.mods ?? [];
    // One run for every mod: they are all under way together, at the run's step (a download, then the install).
    this.busy = run.state === "running";
    this.step = run.step; this.current = run.current ?? null; this.fetched = new Set(run.fetched ?? []);
    for (const id of this.queue) {
      if (run.state === "done") { this.results[id] = { ok: true }; this.fresh.add(id); }
      else if (run.state === "failed") this.results[id] = { ok: false, error: run.error ?? "" };
      else delete this.results[id];
    }
    cx.notify();
  },

  // Polled every second while a run is on; its end refreshes what the mods changed, once.
  /** @this {VolchanHerd} @param {Context} cx @returns {Promise<void>} */
  async poll(cx) {
    if (this.run?.state !== "running" || this.polling) return;
    this.polling = true;
    const doc = /** @type {SetupRun | null} */ (await readJson(runFile()));
    this.polling = false;
    // Until the new run writes its file, the one there is an older run's.
    const ours = doc && (this.run.started ? doc.started === this.run.started : (doc.started ?? 0) >= (this.run.at ?? 0) - 5);
    if (ours) this.follow(doc, cx);
    else if (this.run.state === "running") this.follow(this.run, cx);
    if (this.run.state !== "running") this.finish(cx);
  },

  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  finish(cx) {
    cx.spawn(async (cx) => {
      const doctor = await this.readDoctor();
      const answers = /** @type {SetupAnswers | null} */ (await readJson(`${appHome()}/setup.json`));
      const d = await this.readLocal();
      const gh = await this.githubOk(doctor ?? this.doctor, this.local);
      // Seen; a dead run is written as failed, so nothing (the rail at launch) takes it for one still going.
      const raw = await readTextFile(runFile()).catch(() => /** @type {null} */ (null));
      /** @type {SetupRun | null} */
      let doc = null;
      try { doc = JSON.parse(raw); } catch {}
      if (doc) {
        const end = dead(doc) ? { state: "failed", error: t("progress.interrupted") } : {};
        await writeTextFile(runFile(), JSON.stringify({ ...doc, ...end, seen: true }), raw).catch(() => {});
      }
      this.doctor = doctor ?? this.doctor; this.calendars = d.calendars; this.gh = gh ?? this.gh;
      this.local = { ...this.local, answers: answers ?? this.local.answers };
      this.remember();
      cx.notify();
    });
  },

  /** @this {VolchanHerd} @param {ModRow} m @param {boolean} source this machine publishes the setup (nothing to choose) @returns {Element} */
  modCard(m, source) {
    const th = /** @type {Theme} */ (theme()), { tile, sub, mark, icon } = this.ui, busy = Boolean(this.busy);
    /** @type {string | null} */
    let why = null;
    if (source) why = t("mods.sourceWhy");
    else if (busy) why = t("mods.busyWhy");
    const seg = h_flex().flex_none().gap(2).p(2).rounded(7).bg(`${th.foreground}0d`).children(/** @type {[ModChoice, string][]} */ ([["add", t("choice.add")], ["later", t("choice.later")], ["never", t("choice.never")]]).map(([c, text]) => {
      const on = m.choice === c, blocked = why || (c === "add" && m.missing.length);
      return div().id(`vh-mod-${m.id}-${c}`).px(8).py(3).rounded(5).text_size(11).font_semibold()
        .when(on, (el) => el.bg(`${c === "never" ? th.ansi1 : th.accent}33`).text_color(th.foreground))
        .when(!on && !blocked, (el) => el.text_color(th.dim).cursor_pointer().hover((st) => st.text_color(th.foreground)).on_click((_e, cx) => this.answer(m, c, cx)))
        .when(!on && Boolean(blocked), (el) => el.text_color(th.dim).opacity(0.45).tooltip(why ?? t("mods.missingWhy", { missing: m.missing.join(", ").replaceAll(" or ", t("mods.or")) })))
        .child(text);
    })).when(Boolean(source), (el) => el.opacity(0.6));
    const prereqs = !this.doctor ? div() : !m.needs.length ? sub(t("mods.noPrereq")).text_size(11)
      : h_flex().flex_wrap().gap_x(10).gap_y(2).children(m.needs.map((n) => h_flex().gap(5).items_center()
        .child(mark(n.ok ? "success" : "failed", 12)).child(div().text_size(11).text_color(n.ok ? th.muted : th.ansi1).child(t(n.ok ? "mods.found" : "mods.notFound", { label: n.label })))));
    return v_flex().flex_1().min_w(0).gap(8).p(12).rounded(10).bg(`${th.foreground}0d`).border_1().border_color(`${th.foreground}24`)
      .child(h_flex().gap(10).items_center()
        .child(tile(MOD_ICON[m.id] ?? "package", 28, m.missing.length ? th.dim : th.accent))
        .child(v_flex().flex_1().min_w(0).child(div().text_size(13).font_semibold().truncate().child(m.label)).child(div().font_family(this.ui.mono).text_size(10.5).text_color(th.dim).truncate().child(m.id))))
      .child(div().h(32).overflow_hidden().text_size(11.5).text_color(th.muted).whitespace_normal().line_height("16px").child(m.desc ? m.desc[0].toUpperCase() + m.desc.slice(1) : ""))
      .child(h_flex().gap(6).items_start().child(icon(m.repo ? "git-fork" : "package", 12, th.dim))
        .child(sub(m.repo ? t("mods.fromOrigin", { repo: m.repo }) : t("mods.setupMod")).flex_1().min_w(0).text_size(11).whitespace_normal()))
      .child(h_flex().min_h(26).gap(8).items_center().child(div().flex_1().min_w(0).child(prereqs)).child(seg));
  },

  // The run's mods in the order it goes, from the start: the setup's own (nothing to download), then the
  // downloads in upstream.json's order. The base mods it also rebuilds come from the local cache, not shown.
  /** @this {VolchanHerd} @returns {string[]} */
  ordered() {
    const keys = Object.keys(this.origins), at = (/** @type {string} */ id) => keys.indexOf(id);
    return [...this.queue].sort((a, b) => at(a) - at(b));
  },

  // Footer text while downloading: "Téléchargement 2 sur 4 : X" over the chosen mods that have an origin.
  /** @this {VolchanHerd} @param {ModRow[]} all @returns {string} */
  downloadStep(all) {
    const downloads = this.ordered().filter((id) => this.origins[id]), i = downloads.indexOf(this.current);
    if (i < 0) return t("progress.baseMods");
    return t("progress.downloadingCount", { i: i + 1, n: downloads.length, name: all.find((x) => x.id === this.current)?.label ?? this.current });
  },

  // The mods being installed: done, the one running, queued, failed (with Réessayer).
  /** @this {VolchanHerd} @param {ModRow[]} all @returns {Element[]} */
  progressRows(all) {
    const th = /** @type {Theme} */ (theme()), { mark, icon, sub, button, message } = this.ui, byId = new Map(all.map((m) => [m.id, m]));
    /** @type {Element[]} */
    const rows = [], cards = [];
    for (const id of this.ordered()) {
      const m = byId.get(id) ?? /** @type {ModRow} */ ({ id, label: id }), res = this.results[id];
      /** @type {StateMark | "done"} */
      let state = "queued";
      /** @type {Element | null} */
      let retry = null;
      let text = t("progress.queued"), tone = th.dim;
      // Each row its own state: the downloads go one by one (base mods too), then every mod installs in one copy.
      if (this.busy && !res) {
        if (this.step === "install") { state = "working"; tone = th.working; text = t("progress.installingMod", { mod: m.label }); }
        else if (this.current === id && m.repo) { state = "working"; tone = th.working; text = t("progress.downloading", { repo: m.repo }); }
        else if (!m.repo || this.fetched.has(id)) { state = "done"; text = m.repo ? t("progress.fetched") : t("progress.ready"); }
        else text = t("progress.waitDownload");
      }
      else if (res?.ok) { state = "success"; text = m.repo ? t("progress.activeOrigin", { repo: m.repo }) : t("progress.activeSetup"); }
      else if (res) {
        state = "failed"; text = t("progress.failed"); tone = th.ansi1;
        retry = button(`vh-retry-${id}`, t("button.retry"), (cx) => this.install([id], cx), { kind: "soft", sm: true, icon: "refresh-cw", off: Boolean(this.busy), why: t("mods.busyWhy") });
        const ok = Object.values(this.results).filter((r) => r.ok).length;
        cards.push(m.repo && /resolve|connect|network|timed out|no answer|pas de réponse|unable to access|could not/i.test(res.error ?? "")
          ? message(th.ansi1, "failed", t("fail.title", { mod: m.label }), (ok > 1 ? t("fail.text", { repo: m.repo, n: ok }) : t("fail.textAlone", { repo: m.repo })))
          : message(th.ansi1, "failed", t("fail.installTitle", { mod: m.label }), t("fail.installText", { error: res.error ?? "" })));
      }
      rows.push(h_flex().id(`vh-progress-${id}`).flex_none().gap(10).items_center().px(10).py(4)
        .child(state === "done" ? icon("circle-check", 14, th.muted) : mark(state, 14)).child(icon(MOD_ICON[id] ?? "package", 13, th.dim))
        .child(v_flex().flex_1().min_w(0).child(div().text_size(13).font_semibold().child(m.label)).child(sub(text, state === "success" ? th.dim : tone).truncate()))
        .when(Boolean(retry), (el) => el.child(retry)));
    }
    return [...cards, ...rows];
  },

  // "Mod settings": one row per installed mod that has settings, its state in a line; a click closes this window and
  // opens the mod's own (Revive's settings are a section here). Hidden when no row.
  /** @this {VolchanHerd} @param {Theme} th @param {Model} m @returns {Element | null} */
  modSettings(th, m) {
    const { sec, sub, icon } = this.ui;
    /** @type {SettingsRow[]} */
    const rows = m.inMods.filter((x) => SETTINGS_CMD[x.id]).map((x) => {
      const cmd = SETTINGS_CMD[x.id];
      if (!reachable(cmd)) return { id: x.id, label: x.label, text: t("mods.settingsHidden"), off: true };
      const s = /** @type {{ text?: string, todo?: boolean } | null} */ (shared(`${x.id}.summary`)), text = s?.text || (x.desc ? x.desc[0].toUpperCase() + x.desc.slice(1) : "");
      return { id: x.id, label: x.label, text, todo: Boolean(s?.todo), go: (cx) => this.flushThen(cx, () => { closeDialog(); run(cmd); }) };
    });
    if (this.rv?.version != null && m.rv.s) rows.push({ id: "revive", label: t("nav.revive"), text: m.rv.line, todo: Boolean(m.rv.todo), here: true, go: (cx) => this.openSection("revive", cx) });
    if (!rows.length) return null;
    const list = v_flex().flex_none().rounded(10).border_1().border_color(`${th.foreground}24`).bg(`${th.foreground}0d`).children(rows.map((r, i) =>
      h_flex().id(`vh-set-${r.id}`).h(38).px(12).gap(12).items_center().when(i > 0, (el) => el.border_t(1).border_color(`${th.foreground}14`))
        .when(Boolean(r.off), (el) => el.opacity(0.45).cursor_default())
        .when(!r.off, (el) => el.cursor_pointer().hover((st) => st.bg(th.hover ?? `${th.foreground}0d`)).on_click((_e, cx) => r.go(cx)))
        .child(icon(MOD_ICON[r.id] ?? "package", 14, th.dim))
        .child(div().flex_none().w(150).truncate().text_size(12.5).font_semibold().child(r.label))
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(r.todo ? th.accent : th.muted).child(r.text).tooltip(r.text))
        .when(r.todo, (el) => el.child(div().flex_none().size(7).rounded_full().bg(th.accent)))
        .when(Boolean(r.here), (el) => el.child(sub(t("mods.settingsHere")).flex_none()))
        .when(!r.off, (el) => el.child(icon("chevron-right", 14, th.dim)))));
    return sec(t("sec.modSettings"), list, sub(t("mods.settingsHint")));
  },

  /** @this {VolchanHerd} @param {Theme} th @param {Model} m @returns {SectionView} */
  modsView(th, m) {
    const { sec, sub, para, button, mark, icon } = this.ui, { all, out, inMods, toAdd, source } = m;
    const showProgress = this.queue.length > 0;
    // The install screen (mods under way, then all installed) stays until Suivant: nothing moves on by itself.
    const installScreen = this.busy || m.allIn;
    /** @returns {HeadState} */
    const idle = () => {
      if (m.undecided) return { state: t("mods.toDecide", { n: m.undecided }), tone: th.accent };
      if (toAdd.length && !source) return { state: t("mods.toInstall", { n: toAdd.length }), tone: th.accent };
      if (this.doctor && !out.length) return { state: t("mods.allInstalled"), tone: th.ansi2, mark: "success" };
      return { state: t("sum.mods", { n: inMods.length }), tone: th.muted };
    };
    const head = this.runState(th, m) ?? idle();

    const cards = out.filter((x) => !this.queue.includes(x.id) || this.results[x.id]?.ok === false);
    /** @type {Element[]} */
    const pairs = [];
    for (let i = 0; i < cards.length; i += 2) pairs.push(h_flex().flex_none().gap(10).items_stretch().child(this.modCard(cards[i], source)).child(cards[i + 1] ? this.modCard(cards[i + 1], source) : div().flex_1().min_w(0)));
    const chips = h_flex().flex_wrap().gap(6).children(inMods.map((x) => h_flex().gap(6).items_center().h(24).px(9).rounded_full().border_1().border_color(`${th.foreground}24`)
      .when(this.fresh.has(x.id), (el) => el.border_color(`${th.ansi2}55`))
      .child(icon(MOD_ICON[x.id] ?? "package", 12, th.dim)).child(div().text_size(12).text_color(th.muted).child(x.label))));
    const later = out.filter((x) => x.choice === "later").length, never = out.filter((x) => x.choice === "never").length;
    const step = this.busy && (this.step === "install" ? t("progress.copying") : this.current ? this.downloadStep(all) : t("progress.preparing"));
    // Without the mods' state every mod would look not installed: only the reading line until it is known.
    const body = !this.doctor ? [sub(t("mods.reading"))] : [
      this.modSettings(th, m),
      showProgress ? sec(this.busy ? t("sec.installing") : t("sec.install"), this.progressRows(all)) : null,
      installScreen ? sub(t("mods.othersOpen"), th.muted).whitespace_normal() : null,
      inMods.length ? sec(t("sec.installed"), chips) : null,
      installScreen ? (out.length ? sec(t("sec.toDecide"), sub(t("mods.backAfter")).whitespace_normal()) : null)
        : out.length ? sec(t("sec.toDecide"), para(t("mods.intro")).text_size(12), ...pairs, sub(t("mods.refusedStays")).whitespace_normal())
          : h_flex().gap(8).items_center().child(mark("success", 13)).child(sub(t("mods.allInstalled"))),
    ];

    // Footer: the one real action (install the chosen mods), or where the install is.
    /** @type {Element[]} */
    let actions = [];
    if (this.busy) actions = [h_flex().gap(8).items_center().text_size(12).text_color(th.muted).child(mark("working", 13)).child(step)];
    else if (m.allIn) actions = [sub(t("progress.allActive")).text_size(12)];
    else if (toAdd.length && !source) actions = [sub(t("mods.hint", { add: toAdd.length, later, never })).text_size(12),
      // ponytail: the Claude rules are written beside the install (ms, while configure.py reads them minutes later); await them if that ever races.
      button("vh-primary", t("mods.installCount", { n: toAdd.length }), (cx) => { cx.spawn(() => this.caWriteStep()); this.install(toAdd.map((x) => x.id), cx, this.unsavedAgents()); }, { kind: "primary" })];
    return { ...head, body, actions };
  },

};
