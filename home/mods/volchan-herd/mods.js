import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, appHome, shared, readTextFile, writeTextFile, window, openOverlay } from "herdr";
import { t } from "./i18n.js";
import { closeDialog, maxDialogH } from "./dialog.js";
import { openLink } from "./open-url.js";
import { MOD_ICON, readJson, lastLine, loc, doctorMod, supported } from "./setup.js";
import { runFile, dead, SETTINGS_OPEN, failure, repoName, needLine, installedLines } from "./herd.js";

// Volchan's Herd's Mods section: the installed mods (state, settings, Remove) and the available ones (Install
// checkboxes), their install or removal followed through .setup-run.json.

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

/**
 * A catalogue mod as the Mods section shows it: checked (to install), pending (offered by a version and never shown).
 * @typedef {import("./herd.js").CatalogueMod & { label: string, desc: string, installed: boolean, missing: string[], need: import("./herd.js").NeedLine | null, checked: boolean, pending: boolean, repo: string }} ModRow
 */
/** A mod's install result. @typedef {{ ok: boolean, error?: string }} ModResult */
/**
 * The Mods section's fields on the view.
 * @typedef {object} ModsState
 * @property {Record<string, boolean>} choice the mods checked (true) or unchecked in this window
 * @property {Set<string>} [seenNow] the mods this window recorded as seen: their "new" chip stays while it is open
 * @property {boolean} [seeing] configure.py --later runs
 * @property {string[]} queue the mods of the run shown
 * @property {Record<string, ModResult>} results
 * @property {Set<string>} fresh the mods installed in this window
 * @property {boolean | null} busy a run is under way
 * @property {SetupRun} [run]
 * @property {string} [step]
 * @property {string | null} [current]
 * @property {Set<string>} [fetched]
 * @property {boolean} [polling]
 * @property {boolean} [calWait] waiting for Today's calendar's first read after its install (macOS asks for access)
 * @property {string | null} [needCopied] the mod whose install command was just copied
 * @property {boolean} [needChecking] the doctor is read again (Check again)
 * @property {string[] | null} [removing] the mods the run shown takes out (configure.py --remove)
 * @property {string | null} [removeAsk] the mod whose Remove waits for its confirmation
 * @property {string[] | null} [removed] the mods the last run took out, for the header
 */

// Mixed into VolchanHerd (main.js): `this` is the view.
export default {
  /** @this {VolchanHerd} @returns {ModRow[]} the catalogue mods that run here */
  mods() {
    const doc = this.doctor, ans = this.local?.answers ?? {};
    return this.catalogue.filter((m) => supported(m, doc)).map((m) => {
      const d = doctorMod(doc, m.id), missing = d?.missing ?? [];
      const installed = Boolean(d?.installed) || this.results[m.id]?.ok === true;
      const need = doc ? needLine(m, doc, doc.os ?? window()?.platform ?? "linux") : null;
      // New, as the rail's mark counts it: offered by a version and never shown. A refused mod (an older Never) never is.
      const pending = this.local?.role === "install" && !installed && !(ans.never ?? []).includes(m.id) && !(ans.known ?? ans.skip ?? []).includes(m.id);
      // Nothing installs unchecked: every mod starts unchecked, a missing requirement keeps it so.
      const checked = !missing.length && this.choice[m.id] === true;
      return { ...m, label: loc(m, "label") ?? m.id, desc: loc(m, "desc") ?? "", installed, missing, need, checked, pending, repo: repoName(this.origins[m.id]?.repo) };
    });
  },

  /** @this {VolchanHerd} @param {ModRow} m @param {Context} cx @returns {void} */
  toggleMod(m, cx) {
    this.choice[m.id] = !m.checked;
    cx.notify();
  },

  // The Mods list (or the welcome) shown with new mods in it: they are recorded as seen (configure.py --later), so the rail and the
  // sidebar stop counting them; their "new" chip stays while this window is open. Called every second.
  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  seeMods(cx) {
    if ((this.section !== "mods" && !this.welcome) || !this.ready || !this.doctor || this.busy || this.seeing) return;
    const ids = this.mods().filter((m) => m.pending).map((m) => m.id);
    if (!ids.length) return;
    this.seeing = true;
    this.seenNow = new Set([...(this.seenNow ?? []), ...ids]);
    cx.spawn(async (cx) => {
      await this.setupRun(["--later", ids.join(",")]).catch(() => /** @type {null} */ (null));
      const answers = /** @type {SetupAnswers | null} */ (await readJson(`${appHome()}/setup.json`));
      // Not written (an older configure.py, a failure): taken as seen for this window only, never asked again in a loop.
      const known = answers?.known ?? [];
      this.local = { ...this.local, answers: { ...(answers ?? this.local.answers), known: [...new Set([...known, ...ids])] } };
      this.seeing = false;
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

  // Remove, confirmed in its row: configure.py --remove takes the mod's folder, files and blocks out; data/ and its
  // config.json stay for a reinstall. Followed like an install.
  /** @this {VolchanHerd} @param {string} id @param {Context} cx @returns {void} */
  removeMod(id, cx) {
    if (this.busy) return;
    this.removeAsk = null; this.removed = null;
    this.follow({ mods: [], remove: [id], state: "running", step: "start", at: Date.now() / 1000 }, cx);
    cx.spawn(async (cx) => {
      const r = await this.setupRun(["--remove", id, "--progress", "--detach"]).catch(failure);
      if (r.code !== 0) { this.follow({ mods: [], remove: [id], state: "failed", error: lastLine(r) }, cx); this.finish(cx); }
    });
  },

  // The view of a run: its mods under way together, then all done or all failed together.
  /** @this {VolchanHerd} @param {SetupRun} run @param {Context} cx @returns {void} */
  follow(run, cx) {
    if (dead(run)) run = { ...run, state: "failed", error: t("progress.interrupted") };
    this.run = run;
    this.queue = run.mods ?? [];
    this.removing = run.remove?.length ? run.remove : null;
    this.removed = run.state === "done" && this.removing ? this.removing : null;
    // A removed mod isn't "just installed" any more: the doctor, read again at the end, says it is gone.
    if (this.removed) for (const id of this.removed) { delete this.results[id]; this.fresh.delete(id); }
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
      if (doc && !doc.seen && doc.state === "done" && doc.mods?.includes("calendar-day")) this.chainCalendar(cx);
      this.doctor = doctor ?? this.doctor; this.calendars = d.calendars; this.gh = gh ?? this.gh;
      this.local = { ...this.local, answers: answers ?? this.local.answers };
      this.remember();
      cx.notify();
    });
  },

  // The one window an install chains, once (its run is marked seen first): Today's calendar's setup when it has nothing
  // to show, on its iCal field (Linux, a PC without classic Outlook) or its macOS access (refused). Its first read waits
  // for macOS's access question: the footer says so meanwhile. Volchan's Herd makes way.
  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  chainCalendar(cx) {
    cx.spawn(async (cx) => {
      const mac = window()?.platform === "macos", until = Date.now() + (mac ? 60000 : 10000);
      this.calWait = mac; cx.notify();
      /** @type {{ state?: "denied" | "none" | "ok" } | null} */
      let s = null;
      while (!s?.state && Date.now() < until) { await cx.sleep(500); s = /** @type {{ state?: "denied" | "none" | "ok" } | null} */ (shared("calendar-day.summary")); }
      this.calWait = false; cx.notify();
      if (s?.state !== "none" && s?.state !== "denied") return;
      openOverlay({ mod: "calendar-day", kind: "dialog", width: 640, height: maxDialogH(), props: { setup: true, focus: s.state === "none" ? "ical" : "macos", from: "volchan-herd" } });
      closeDialog();
    });
  },

  // An available mod: its Install checkbox (off and dimmed with the reason when a requirement is missing), name (id and
  // origin in its tooltip), what it brings, and its requirement line under it, with the fix when something is missing.
  /** @this {VolchanHerd} @param {ModRow} m @param {boolean} source this machine publishes the setup (nothing to choose) @returns {Element} */
  availableRow(m, source) {
    const th = /** @type {Theme} */ (theme()), busy = Boolean(this.busy);
    /** @type {string | null} */
    let why = null;
    if (source) why = t("mods.sourceWhy");
    else if (busy) why = t("mods.busyWhy");
    const n = m.need, needText = n ? t(n.key, n.vars) : "", blocked = why ?? (m.missing.length ? needText : null), desc = m.desc ? m.desc[0].toUpperCase() + m.desc.slice(1) : "";
    const box = div().id(`vh-mod-check-${m.id}`).size(16).flex_none().flex().items_center().justify_center().rounded(4)
      .tooltip(blocked ?? t("mods.install"))
      .when(m.checked, (el) => el.bg(th.accent).child(this.ui.icon("check", 11, th.accent_foreground ?? th.background)))
      .when(!m.checked, (el) => el.border_1().border_color(`${th.foreground}55`))
      .when(Boolean(blocked), (el) => el.opacity(0.45).cursor_default())
      .when(!blocked, (el) => el.cursor_pointer().on_click((_e, cx) => this.toggleMod(m, cx)));
    return v_flex().id(`vh-mod-${m.id}`).flex_none().min_h(40).px(12).py(7).gap(3)
      .child(h_flex().gap(10).items_center()
        .child(box)
        .child(div().id(`vh-mod-name-${m.id}`).flex_none().text_size(12.5).font_semibold().text_color(m.missing.length ? th.muted : th.foreground)
          .tooltip(m.repo ? t("mods.originTip", { id: m.id, repo: m.repo }) : t("mods.ownTip", { id: m.id })).child(m.label))
        .child(div().id(`vh-mod-desc-${m.id}`).flex_1().min_w(0).truncate().text_size(11.5).text_color(th.muted).tooltip(desc).child(desc))
        .when(m.pending || Boolean(this.seenNow?.has(m.id)), (el) => el.child(this.ui.chip(t("mods.new"), th.accent, `${th.accent}33`))))
      .when(Boolean(n), (el) => el.child(h_flex().pl(26).flex_wrap().gap(8).items_center()
        .child(div().id(`vh-need-${m.id}`).max_w(360).truncate().text_size(11).text_color(n.tone === "missing" ? th.dim : th.muted).tooltip(needText).child(needText))
        .when(n.tone === "missing", (e2) => e2.child(this.needFix(m)))));
  },

  // Under a missing requirement: this system's install command with Copy (or a link when no command is safe), then
  // Check again (reads the doctor again).
  /** @this {VolchanHerd} @param {ModRow} m @returns {Element} */
  needFix(m) {
    const th = /** @type {Theme} */ (theme()), { button } = this.ui, n = m.need;
    /** @param {Context} cx */
    const copy = (cx) => {
      cx.write_to_clipboard(n.cmd);
      this.needCopied = m.id;
      cx.notify();
      cx.spawn(async (cx) => { await cx.sleep(2000); if (this.needCopied === m.id) { this.needCopied = null; cx.notify(); } });
    };
    return h_flex().flex_wrap().gap(6).items_center()
      .when(Boolean(n.cmd), (el) => el.child(div().min_w(0).truncate().font_family(this.ui.mono).text_size(10.5).text_color(th.dim).child(n.cmd))
        .child(button(`vh-need-copy-${m.id}`, this.needCopied === m.id ? t("need.copied") : t("need.copy"), copy, { kind: "ghost", sm: true, icon: "copy" })))
      .when(!n.cmd && Boolean(n.url), (el) => el.child(button(`vh-need-how-${m.id}`, t("need.howTo", { tool: n.tool }), () => { openLink(n.url); }, { kind: "ghost", sm: true, icon: "external-link" })))
      .child(button(`vh-need-check-${m.id}`, t("need.checkAgain"), (cx) => this.checkNeeds(cx), { kind: "ghost", sm: true, icon: "refresh-cw", busy: Boolean(this.needChecking) }));
  },

  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  checkNeeds(cx) {
    if (this.needChecking) return;
    this.needChecking = true;
    cx.notify();
    cx.spawn(async (cx) => {
      this.doctor = (await this.readDoctor()) ?? this.doctor;
      this.needChecking = false;
      cx.notify();
    });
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
          ? message(th.ansi1, "failed", t("fail.title", { mod: m.label }), (ok > 1 ? t("fail.text", { repo: m.repo, n: ok }) : t("fail.textAlone", { repo: m.repo })), { detail: res.error })
          : message(th.ansi1, "failed", t("fail.installTitle", { mod: m.label }), t("fail.installText", { error: res.error ?? "" })));
      }
      rows.push(h_flex().id(`vh-progress-${id}`).flex_none().gap(10).items_center().px(10).py(4)
        .child(state === "done" ? icon("circle-check", 14, th.muted) : mark(state, 14)).child(icon(MOD_ICON[id] ?? "package", 13, th.dim))
        .child(v_flex().flex_1().min_w(0).child(div().text_size(13).font_semibold().child(m.label)).child(sub(text, state === "success" ? th.dim : tone).truncate()))
        .when(Boolean(retry), (el) => el.child(retry)));
    }
    return [...cards, ...rows];
  },

  // "Installed": one row per installed mod, those that need the person first (in the accent colour, with their action):
  // its state line, Settings when it has its own (Revive's are a section here), and Remove, confirmed once in the row.
  /** @this {VolchanHerd} @param {Theme} th @param {Model} m @returns {{ el: Element | null, todo: number }} its section, and how many need the person */
  installedList(th, m) {
    if (!m.inMods.length) return { el: null, todo: 0 };
    const { list, nested, button, message, miniTile, icon, sec } = this.ui, busy = Boolean(this.busy);
    const byId = new Map(m.inMods.map((x) => [x.id, x]));
    /** @param {string} id */
    const summary = (id) => (id === "revive" ? (m.rv.s ? { text: m.rv.line, todo: Boolean(m.rv.todo) } : null) : /** @type {{ text?: string, todo?: boolean, state?: string } | null} */ (shared(`${id}.summary`)));
    const lines = installedLines(m.inMods.map((x) => ({ id: x.id, text: x.desc ? x.desc[0].toUpperCase() + x.desc.slice(1) : "" })), { summary, gh: this.gh });
    /** @param {string} id @param {Record<string, unknown>} [extra] @returns {{ go: (cx: Context) => void } | null} */
    const settings = (id, extra) => {
      if (id === "revive") return this.rv?.version != null ? { go: (cx) => this.openSection("revive", cx) } : null;
      return SETTINGS_OPEN[id] ? { go: (cx) => this.openSettings(id, cx, extra) } : null;
    };
    const github = this.todo().find((r) => r.id === "gh");
    const el = sec(t("sec.installed"), list(...lines.map((l) => {
      const x = byId.get(l.id), set = settings(l.id, l.act === "access" ? { focus: "macos" } : undefined), removing = busy && Boolean(this.removing?.includes(l.id));
      const text = removing ? t("progress.removing", { mod: x.label }) : l.key ? t(l.key) : l.text;
      /** @type {Element | null} */
      let act = null;
      if (l.act === "github" && github?.go) act = button(`vh-act-${l.id}`, t("row.connect"), (cx) => github.go(cx), { kind: "soft", sm: true, off: busy, why: t("mods.busyWhy") });
      else if ((l.act === "settings" || l.act === "access") && set) act = button(`vh-act-${l.id}`, l.act === "access" ? t("mods.allow") : t("mods.settings"), (cx) => set.go(cx), { kind: "soft", sm: true });
      const row = h_flex().id(`vh-inst-${l.id}`).min_h(40).px(12).py(5).gap(10).items_center()
        .child(miniTile(icon(MOD_ICON[l.id] ?? "package", 12, th.muted), 24))
        .child(div().id(`vh-inst-name-${l.id}`).flex_none().text_size(12.5).font_semibold()
          .tooltip(x.repo ? t("mods.originTip", { id: x.id, repo: x.repo }) : t("mods.ownTip", { id: x.id })).child(x.label))
        .child(div().id(`vh-inst-line-${l.id}`).flex_1().min_w(0).truncate().text_size(11.5).text_color(removing ? th.working : l.todo ? th.accent : th.muted).tooltip(text).child(text))
        .when(Boolean(act), (el) => el.child(act))
        .when(Boolean(set) && !act, (el) => el.child(button(`vh-settings-${l.id}`, t("mods.settings"), (cx) => set.go(cx), { kind: "ghost", sm: true })))
        .child(button(`vh-remove-${l.id}`, t("mods.remove"), (cx) => { this.removeAsk = l.id; cx.notify(); },
          { kind: "ghost", sm: true, busy: removing, off: busy || m.source || this.removeAsk === l.id, why: m.source ? t("mods.sourceWhy") : busy ? t("mods.busyWhy") : null }));
      if (this.removeAsk !== l.id || busy) return row;
      return [row, nested(v_flex().id(`vh-remove-ask-${l.id}`).px(12).pb(10).gap(8)
        .child(message(th.ansi1, "warning", t("mods.removeAsk", { mod: x.label }), t("mods.removeKept")))
        .child(h_flex().gap(8).justify_end()
          .child(button(`vh-remove-cancel-${l.id}`, t("base.cancel"), (cx) => { this.removeAsk = null; cx.notify(); }, { sm: true }))
          .child(button(`vh-remove-go-${l.id}`, t("mods.removeGo"), (cx) => this.removeMod(l.id, cx), { kind: "danger", sm: true }))))];
    }).flat()));
    return { el, todo: lines.filter((l) => l.todo).length };
  },

  /** @this {VolchanHerd} @param {Theme} th @param {Model} m @returns {SectionView} */
  modsView(th, m) {
    const { sec, sub, button, mark, list, message } = this.ui, { all, out, inMods, toAdd, source } = m;
    const showProgress = this.queue.length > 0;
    // The install screen (mods under way, then all installed) stays until Suivant: nothing moves on by itself.
    const installScreen = (this.busy && !this.removing) || m.allIn;
    const installed = this.doctor ? this.installedList(th, m) : { el: null, todo: 0 };
    /** @returns {HeadState} */
    const idle = () => {
      if (toAdd.length && !source) return { state: t("mods.toInstall", { n: toAdd.length }), tone: th.accent };
      if (installed.todo) return { state: t("mods.stateLine", { n: inMods.length, todo: installed.todo }), tone: th.accent };
      if (this.doctor && !out.length) return { state: t("mods.allInstalled"), tone: th.ansi2, mark: "success" };
      return { state: t("sum.mods", { n: inMods.length }), tone: th.muted };
    };
    const head = this.runState(th, m) ?? idle();

    const rows = out.filter((x) => !this.queue.includes(x.id) || this.results[x.id]?.ok === false);
    const removeFailed = this.removing && this.run?.state === "failed";
    let step = t("progress.preparing");
    if (this.removing) step = t("progress.removing", { mod: this.modLabels(this.removing) });
    else if (this.step === "install") step = t("progress.copying");
    else if (this.current) step = this.downloadStep(all);
    // Without the mods' state every mod would look not installed: only the reading line until it is known.
    const body = !this.doctor ? [this.local?.cloneMissing ? this.cloneMissingCard(th) : sub(t("mods.reading"))] : [
      removeFailed ? message(th.ansi1, "failed", t("state.removeFailed", { mod: this.modLabels(this.removing) }), t("mods.removeFailedText"), { detail: this.run.error }) : null,
      showProgress ? sec(this.busy ? t("sec.installing") : t("sec.install"), this.progressRows(all)) : null,
      installScreen ? sub(t("mods.othersOpen"), th.muted).whitespace_normal() : null,
      installed.el,
      installScreen ? (out.length ? sec(t("sec.available"), sub(t("mods.backAfter")).whitespace_normal()) : null)
        : out.length ? sec(t("sec.available"), list(...rows.map((x) => this.availableRow(x, source))), sub(t("mods.reversible")).whitespace_normal())
          : h_flex().gap(8).items_center().child(mark("success", 13)).child(sub(t("mods.allInstalled"))),
    ];

    // Footer: the one real action (install the chosen mods), or where the install or removal is.
    /** @type {Element[]} */
    let actions = [];
    if (this.calWait) actions = [h_flex().gap(8).items_center().text_size(12).text_color(th.muted).child(mark("working", 13)).child(t("progress.calendarAccess"))];
    else if (this.busy) actions = [h_flex().gap(8).items_center().text_size(12).text_color(th.muted).child(mark("working", 13)).child(step)];
    else if (m.allIn) actions = [sub(t("progress.allActive")).text_size(12)];
    else if (toAdd.length && !source) actions = [sub(t("mods.hint", { n: toAdd.length })).text_size(12),
      button("vh-primary", t("mods.installCount", { n: toAdd.length }), (cx) => this.install(toAdd.map((x) => x.id), cx, this.unsavedAgents()), { kind: "primary" })];
    return { ...head, body, actions };
  },

  // A mod's own settings window, opened directly (its block may be hidden); Volchan's Herd makes way, the window's
  // header links back to Mods.
  /** @this {VolchanHerd} @param {string} id @param {Context} cx @param {Record<string, unknown>} [extra] more props (calendar: focus) @returns {void} */
  openSettings(id, cx, extra = {}) {
    const o = SETTINGS_OPEN[id];
    this.flushThen(cx, () => {
      openOverlay({ mod: id, kind: "dialog", width: o.width, ...(o.full ? { height: maxDialogH() } : {}), props: { ...o.props, ...extra, from: "volchan-herd" } });
      closeDialog();
    });
  },

  /** The mods' names, for a removal's lines. @this {VolchanHerd} @param {string[]} ids @returns {string} */
  modLabels(ids) {
    const all = this.mods();
    return ids.map((id) => all.find((x) => x.id === id)?.label ?? id).join(", ");
  },

};
