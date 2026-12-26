import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { appHome, hc, run, terminals, notify, shared, setShared, readTextFile, checking } from "herdr";
import { t, lang } from "./i18n.js";
import { closeDialog } from "./dialog.js";
import { HERD, MOD_ICON, lastLine } from "./setup.js";
import { failure, machineWord } from "./herd.js";

// Volchan's Herd's Updates section (moved from Mod updates' install view, which only the publishing machine keeps):
// the version jump, what changes, the mods new with that version (checked when recommended, installed with the update
// through configure.py --update --add), the files changed here, one "Update to <version>". A file changed here that
// conflicts goes to the main coding agent, merging in a terminal of its own in the background; the update then takes
// its merge. The last check is shared ("setup.update", the rail and Overview read it).

/** @typedef {import("./main.js").default} VolchanHerd */
/** @typedef {import("./herd.js").Theme} Theme */
/** @typedef {import("./herd.js").Element} Element */
/** @typedef {import("./herd.js").Context} Context */
/** @typedef {import("./herd.js").KnownAgent} KnownAgent */
/** @typedef {import("./main.js").SectionView} SectionView */
/** @typedef {{ version: string, notes: string[] }} VersionNotes one published version's release notes */
/** @typedef {{ id: string, label?: string, desc?: string, later?: boolean, never?: boolean, recommended?: boolean }} OfferedMod */
/** @typedef {{ role?: string, error?: string, current?: string, latest?: string, update?: boolean, new?: number, notes?: VersionNotes[], offer?: OfferedMod[], conflicts?: string[], merged?: boolean, edited?: string[] }} SetupState configure.py --check (shared "setup.update") */
/** @typedef {{ key: string, term: string, agent: string, what: string, task: string, sent: boolean, worked?: boolean, status?: string, asking?: boolean }} AgentRun the agent merging (shared AGENT_KEY, as Mod updates did) */
/** @typedef {{ s: SetupState | null, checking: boolean, busy: boolean, result: { ok: boolean, error?: string, version?: string, added?: string[] } | null, pick: Set<string> | null, agent: AgentRun | null, starting: boolean, checkedAt: number | null }} UpState */
/** The section's fields on the view. @typedef {{ up: UpState }} UpdatesState */

const AGENT_KEY = "mod-updates.agent";
const SETUP_MERGE = ".merge/_setup";

// A release note "Area: what changed" (French "Area : …"): its area, then the change with a capital.
/** @param {string} n @returns {{ area: string | null, text: string }} */
export function noteParts(n) {
  const m = /^([^:]{2,40}?)\s?:\s+(.+)$/.exec(n);
  return m ? { area: m[1], text: m[2][0].toUpperCase() + m[2].slice(1) } : { area: null, text: n };
}

// The new mods checked at first: the recommended ones never refused.
/** @param {OfferedMod[]} offer @returns {Set<string>} */
export const firstPick = (offer) => new Set(offer.filter((m) => m.recommended && !m.never).map((m) => m.id));

// configure.py's arguments for the update, with the new mods picked.
/** @param {Set<string>} pick @returns {string[]} */
export const updateArgs = (pick) => ["--update", ...(pick.size ? ["--add", [...pick].sort().join(",")] : [])];

// Mixed into VolchanHerd (main.js): `this` is the view.
export default {
  /** @this {VolchanHerd} @returns {void} */
  initUpdates() {
    this.up = { s: /** @type {SetupState | null} */ (shared("setup.update")), checking: false, busy: false, result: null, pick: null, agent: null, starting: false, checkedAt: null };
  },

  // The published version, asked again (the section's showing, Check again, an agent done); the merged files read too.
  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  checkUpdates(cx) {
    if (checking() || this.up.checking || this.local?.role !== "install") return;
    this.up.checking = true; cx.notify();
    const ar = /** @type {AgentRun | null} */ (shared(AGENT_KEY));
    if (!this.up.agent && ar?.key === "setup" && terminals().some((x) => x.address === ar.term)) { this.up.agent = ar; this.upWatch(cx); }
    cx.spawn(async (cx) => {
      const r = await this.setupRun(["--check"]).catch(failure);
      /** @type {SetupState} */
      let s;
      try { s = r.code === 0 ? { role: "install", ...JSON.parse(r.stdout) } : { role: "install", error: lastLine(r) }; } catch { s = { role: "install", error: lastLine(r) }; }
      if (s.conflicts?.length) {
        const texts = await Promise.all(s.conflicts.map((f) => readTextFile(`${appHome()}/${SETUP_MERGE}/${f}`).catch(() => /** @type {null} */ (null))));
        s.merged = texts.every((x) => x != null && !x.includes("<<<<<<< local"));
      }
      if (!s.error) setShared("setup.update", s);
      this.up.s = s; this.up.checking = false; this.up.checkedAt = Date.now();
      if (!this.up.pick) this.up.pick = firstPick(s.update ? s.offer ?? [] : []);
      cx.notify();
    });
  },

  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  runUpdate(cx) {
    const s = this.up.s, pick = this.up.pick ?? new Set();
    if (this.up.busy || !s?.update) return;
    this.up.busy = true; this.up.result = null; cx.notify();
    cx.spawn(async (cx) => {
      const r = await this.setupRun(updateArgs(pick)).catch(failure);
      this.up.busy = false;
      if (r.code !== 0) { this.up.result = { ok: false, error: lastLine(r) }; cx.notify(); return; }
      this.up.result = { ok: true, version: s.latest, added: [...pick] };
      setShared("setup.update", { ...s, update: false, new: 0, current: s.latest, conflicts: [], merged: false });
      this.up.s = { ...s, update: false, current: s.latest };
      const d = await this.readLocal();
      Object.assign(this, d);
      this.finish(cx);
      cx.notify();
    });
  },

  // The agents that can merge here, the main one first: the setup's chosen ones installed, else every installed one.
  /** @this {VolchanHerd} @returns {KnownAgent[]} */
  upResolvers() {
    const installed = (this.known ?? []).filter((a) => a.installed && a.run?.length), c = this.chosen();
    const chosen = installed.filter((a) => c?.agents?.includes(a.key)), list = chosen.length ? chosen : installed;
    const main = list.find((a) => a.key === c?.main) ?? list[0];
    return main ? [main, ...list.filter((a) => a !== main)] : [];
  },

  // The agent starts on this computer's core in the app folder, in a terminal of its own in the background, with the
  // setup's merge prompt and the files to merge; followed here until its terminal ends, then the check runs again.
  /** @this {VolchanHerd} @param {KnownAgent} agent @param {Context} cx @returns {void} */
  upResolve(agent, cx) {
    if (this.up.starting) return;
    this.up.starting = true; cx.notify();
    cx.spawn(async (cx) => {
      const dir = `${appHome()}/prompts`, none = () => /** @type {null} */ (null);
      const en = lang() === "en" ? await readTextFile(`${dir}/resolve-setup-conflicts.en.md`).catch(none) : null;
      const prompt = en ?? (await readTextFile(`${dir}/resolve-setup-conflicts.md`).catch(none)) ?? "";
      const task = `${prompt.trim()}\n\n${t("up.conflictingFiles", { files: (this.up.s?.conflicts ?? []).join(", ") })}\n`;
      const direct = ["claude", "codex"].includes(agent.key);
      const r = await hc(["run", "--bg", "--json", "--no-parent", "--cwd", appHome(), ...agent.run, ...(direct ? [task] : [])]).catch(failure);
      /** @type {string | null} */
      let term = null;
      try { term = r.code === 0 ? JSON.parse(r.stdout).address : null; } catch {}
      this.up.starting = false;
      if (!term) { notify({ title: t("up.startFailed", { agent: agent.name }), body: lastLine(r), level: "error" }); cx.notify(); return; }
      this.up.agent = { key: "setup", term, agent: agent.name, what: HERD, task, sent: direct };
      setShared(AGENT_KEY, this.up.agent);
      this.upWatch(cx);
      cx.notify();
    });
  },

  // Follows the agent: its state, the prompt pasted once it is ready (no first-message argument), one check once it ends.
  /** @this {VolchanHerd} @param {Context} cx @returns {void} */
  upWatch(cx) {
    const ar = this.up.agent;
    cx.spawn(async (cx) => {
      const since = Date.now();
      for (let was = null, seen = false; this.up.agent === ar;) {
        const term = terminals().find((x) => x.address === ar.term);
        seen ||= Boolean(term);
        const live = term && (term.state ?? "live") === "live";
        const st = live ? term.status ?? "starting" : seen || Date.now() - since > 60000 ? "gone" : "starting";
        if (st !== ar.status) { ar.status = st; cx.notify(); }
        if (was === "working" && st !== "working") ar.worked = true;
        if (!ar.sent && (st === "idle" || st === "done")) {
          ar.sent = (await hc(["send", ar.term, ar.task]).catch(failure)).code === 0;
          if (ar.sent) {
            await cx.sleep(3000);
            if (terminals().find((x) => x.address === ar.term)?.status !== "working") await hc(["keys", ar.term, "enter"]).catch(failure);
          }
        }
        const asking = ar.sent && Boolean(ar.worked) && (st === "done" || st === "idle" || st === "blocked");
        if (asking !== Boolean(ar.asking)) { ar.asking = asking; cx.notify(); }
        if (st === "gone") {
          this.up.agent = null;
          if (/** @type {AgentRun | null} */ (shared(AGENT_KEY))?.term === ar.term) setShared(AGENT_KEY, null);
          this.checkUpdates(cx);
          return;
        }
        was = st;
        await cx.sleep(1000);
      }
    });
  },

  // The sidebar's mark: a merge to do, else the version waiting (the last check, this window's or the rail's).
  /** @this {VolchanHerd} @returns {import("./main.js").NavMark | null} */
  upMark() {
    const s = this.up?.s ?? /** @type {SetupState | null} */ (shared("setup.update"));
    if (this.up?.busy) return { state: "working" };
    if (!s || s.error || s.role === "source") return null;
    if (s.conflicts?.length && !s.merged) return { state: "warning" };
    return s.update ? { count: 1 } : null;
  },

  // ---------- the section ----------

  /** @this {VolchanHerd} @param {Theme} th @returns {SectionView} */
  updatesView(th) {
    const { sec, list, row, button, message, icon, tile, sub, mono, mark, chip } = this.ui, u = this.up, s = u.s, res = u.result;
    const cur = s?.current ?? this.local?.version ?? "?", latest = s?.latest ?? cur, files = s?.conflicts ?? [], edited = s?.edited ?? [];
    const agent = u.agent?.agent ?? this.upResolvers()[0]?.name ?? "";
    const ver = (/** @type {string} */ text) => div().font_family(mono).text_size(14).child(text);
    const jump = () => h_flex().gap(8).items_center().font_family(mono).text_size(14).text_color(th.muted)
      .child(cur).child(icon("arrow-right", 13, th.dim)).child(div().text_color(th.accent).font_bold().child(latest));
    const hero = (/** @type {string} */ title, /** @type {Element} */ main, /** @type {string | null} */ line = null, /** @type {string} */ lineTone = th.dim) => h_flex().flex_none().gap(14).items_center()
      .child(tile("package-check", 40, th.accent))
      .child(v_flex().flex_1().min_w(0).gap(2).child(div().text_size(14).font_bold().child(title)).child(main)
        .when(Boolean(line), (el) => el.child(sub(line, lineTone).whitespace_normal())));
    const notes = (s?.update ? s.notes ?? [] : []).filter((v) => v.notes.length);
    const notesSec = notes.length ? sec(t("up.changes"), list(...notes.map((v, i) => v_flex().id(`vh-up-notes-${i}`).px(12).py(10).gap(6)
      .child(div().font_family(mono).text_size(11).text_color(th.dim).child(v.version))
      .children(v.notes.map((n) => {
        const p = noteParts(n);
        return h_flex().gap(8).items_start().when(Boolean(p.area), (el) => el.child(div().flex_none().mt(1).child(chip(p.area, th.muted, `${th.foreground}0f`))))
          .child(div().flex_1().min_w(0).text_size(12.5).line_height("18px").whitespace_normal().child(p.text));
      }))))) : null;
    const offer = s?.update ? s.offer ?? [] : [], pick = u.pick ?? new Set();
    const offerSec = offer.length ? sec(t("up.newMods"), list(...offer.map((m) => {
      const on = pick.has(m.id);
      const box = div().size(16).flex_none().flex().items_center().justify_center().rounded(4)
        .when(on, (el) => el.bg(th.accent).child(icon("check", 11, th.accent_foreground ?? th.background)))
        .when(!on, (el) => el.border_1().border_color(`${th.foreground}55`));
      return row(`vh-up-new-${m.id}`, { lead: h_flex().gap(10).items_center().child(box).child(icon(MOD_ICON[/** @type {keyof typeof MOD_ICON} */ (m.id)] ?? "package", 14, th.dim)),
        title: m.label ?? m.id, desc: m.desc ?? null, descColor: th.muted, controls: [on ? sub(t("up.withUpdate")) : null] })
        .cursor_pointer().on_click((_e, cx) => { const p = new Set(pick); if (on) p.delete(m.id); else p.add(m.id); u.pick = p; cx.notify(); });
    }))) : null;
    const editedLine = (/** @type {string} */ key) => (edited.length ? h_flex().flex_none().gap(6).items_start().child(div().pt(2).child(icon("pencil-line", 12, th.dim)))
      .child(div().flex_1().min_w(0).text_size(11.5).line_height("16px").text_color(th.muted).whitespace_normal().tooltip(edited.join("\n")).child(t(key, { n: edited.length })))
      : null);
    const updateTo = (/** @type {{ off?: boolean, why?: string | null, busy?: boolean }} */ o = {}) => button("vh-up-go", t("up.updateTo", { version: latest }), (cx) => this.runUpdate(cx), { kind: "primary", icon: "download", ...o });
    const checkAgain = button("vh-up-check", t("up.checkAgain"), (cx) => this.checkUpdates(cx), { kind: "ghost", sm: true, icon: "refresh-cw", busy: u.checking });
    const fix = () => {
      const [main] = this.upResolvers();
      return main ? button("vh-up-fix", t("up.resolveWith", { agent: main.name }), (cx) => this.upResolve(main, cx), { kind: "soft", sm: true, icon: "sparkles", busy: u.starting })
        : button("vh-up-fix", t("up.resolveWithAgent"), () => {}, { kind: "soft", sm: true, icon: "sparkles", off: true, why: t("up.noAgentWhy") });
    };
    const agentPanel = () => {
      const r = u.agent;
      if (!r) return [];
      const [color, state, title] = r.asking ? [th.ansi3, "warning", t(r.status === "blocked" ? "up.agentBlocked" : "up.agentAsking", { agent: r.agent })]
        : r.status === "working" ? [th.working, "working", t("up.agentWorking", { agent: r.agent })] : [th.muted, "queued", t("up.agentStarting", { agent: r.agent })];
      return [message(color, state, title, r.asking ? t("up.agentAskingText") : t("up.mergingText", { agent: r.agent }), { extra: [h_flex().gap(8)
        .child(button("vh-up-term", t("up.openTerminal"), (cx) => this.flushThen(cx, () => { closeDialog(); run("terminal.peek", { terminal: r.term }); }), { sm: true, icon: "terminal" }))
        .child(button("vh-up-stop", t("up.stop"), () => { hc(["kill", r.term]).catch(failure); }, { sm: true, kind: "ghost", icon: "x" }))] })];
    };
    const mw = machineWord();
    const backupFirst = div().text_size(12).text_color(th.muted).child(t("up.backupFirst"));

    if (this.local?.role === "source") {
      return { state: t("up.publisherState"), tone: th.muted, body: [hero(HERD, ver(cur), t("up.publisher")),
        h_flex().child(button("vh-up-publisher", t("up.openPublisher"), (cx) => this.flushThen(cx, () => { closeDialog(); run("mod.open", { name: "mod-updates" }); }), { kind: "soft", sm: true, icon: "external-link" }))] };
    }
    if (this.local?.role !== "install") return { state: t("up.none"), tone: th.muted, body: [sub(t("up.none"))] };
    if (u.busy) return { state: t("up.updating"), tone: th.working, mark: "working", body: [hero(t("up.updating"), jump(), t("up.backupThenApply")), notesSec], actions: [updateTo({ busy: true })] };
    if (res?.ok) {
      return { state: t("up.applied", { version: res.version }), tone: th.ansi2, mark: "success", body: [hero(t("up.applied", { version: res.version }), ver(res.version), t("up.appliedPane")),
        res.added.length ? sec(t("up.added"), list(...res.added.map((id) => row(`vh-up-added-${id}`, { lead: icon(MOD_ICON[/** @type {keyof typeof MOD_ICON} */ (id)] ?? "package", 14, th.dim), title: offer.find((m) => m.id === id)?.label ?? id,
          desc: t("up.installedActive"), controls: [mark("success", 14)] })))) : null, editedLine("up.editsKept")] };
    }
    if (files.length && u.agent) {
      return { state: t("up.merging", { agent, n: files.length }), tone: th.ansi3, mark: "working", body: [hero(t("up.available", { version: latest }), jump()), ...agentPanel(), notesSec],
        actions: [updateTo({ off: true, why: t("up.working", { agent }) })] };
    }
    if (files.length && s?.merged) {
      return { state: t("up.mergeReady"), tone: th.ansi2, mark: "success", body: [hero(t("up.available", { version: latest }), jump()),
        message(th.ansi2, "success", t("up.mergeReady"), t("up.mergedText", { files: files.join(", ") })), notesSec, offerSec], actions: [backupFirst, updateTo()] };
    }
    if (files.length) {
      return { state: t("up.conflictHead", { n: files.length }), tone: th.ansi3, mark: "warning", body: [hero(t("up.available", { version: latest }), jump()),
        message(th.ansi3, "warning", t("up.localConflicts", { n: files.length }), t("up.localConflictsText"), { extra: [
          v_flex().gap(3).children(files.map((f) => h_flex().gap(7).items_center().child(icon("git-merge", 12, th.dim)).child(div().min_w(0).truncate().font_family(mono).text_size(11.5).child(f)))),
          h_flex().child(fix())] }), notesSec], actions: [updateTo({ off: true, why: t("up.mergeFirstWhy", { n: files.length }) })] };
    }
    if (res && !res.ok) {
      return { state: t("up.failed"), tone: th.ansi1, mark: "failed", body: [hero(t("up.available", { version: latest }), jump(), t("up.failedNothing"), th.ansi1),
        message(th.ansi1, "failed", t("up.failed"), res.error)], actions: [button("vh-up-retry", t("up.retry"), (cx) => this.runUpdate(cx), { kind: "primary", icon: "rotate-ccw" })] };
    }
    if (!s || (u.checking && !s.update)) return { state: t("up.checking"), tone: th.dim, mark: "refreshing", body: [hero(HERD, ver(t("up.installed", { version: cur })), t("up.checking")), editedLine("up.editsLater")] };
    if (s.error) {
      return { state: t("up.cannotCheck"), tone: th.ansi1, mark: "failed", body: [hero(HERD, ver(t("up.installed", { version: cur })), t("up.cantRead"), th.ansi1),
        message(th.ansi1, "failed", t("up.cannotCheck"), s.error, { extra: [h_flex().child(checkAgain)] })] };
    }
    if (s.update) {
      return { state: t("up.available", { version: latest }), tone: th.accent, body: [hero(t("up.available", { version: latest }), jump()), notesSec, offerSec, editedLine(`up.edited.${mw}`)],
        actions: [backupFirst, updateTo({ off: u.checking, why: t("up.checking") })] };
    }
    const ago = u.checkedAt ? Math.round((Date.now() - u.checkedAt) / 60000) : null;
    return { state: t("up.upToDate"), tone: th.ansi2, mark: "success", right: checkAgain,
      body: [hero(HERD, ver(cur), ago === null ? t("up.upToDate") : t("up.checked", { when: ago < 1 ? t("up.justNow") : t("up.minAgo", { n: ago }) })), editedLine("up.editsLater")] };
  },
};
