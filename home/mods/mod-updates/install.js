import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { shared } from "herdr";
import { t } from "./i18n.js";
import { closeDialog } from "./dialog.js";
import { HERD, loc } from "./setup.js";

/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("gpui-kit").Color} Color */
/** @typedef {import("./main.js").SetupState} SetupState */
/** @typedef {import("./main.js").VersionNotes} VersionNotes */
/** @typedef {import("./main.js").CatalogueMod} CatalogueMod */
/**
 * One state of the page.
 * @typedef {{ headline: string, tone: Color, main: Element | null, line: string, lineTone?: Color, blocks: Element[], actions: Element[], hint?: [string, string?] | null }} PageState
 */

// Mod updates on an installed copy: Volchan's Herd only, one column read like a release note. Mixed into
// ModUpdates (main.js), so `this` is the view.
export default {
  // ---------- install: Volchan's Herd only, one column read like a release note ----------
  /** @this {import("./main.js").default} @param {import("./main.js").Pieces} u @returns {Element} */
  renderInstall(u) {
    const { th, mono, icon, tile, button, sub, para, note, sec, message, fileLines, showAgent, fixButton, footerBar, hintOf, busyHint, header, frame, modIcon, info, applied, cat, catOut, catOthers, openHerd, when, summaryOf, agentPanel } = { ...u, ...this.setupView() };
    const { s, offer } = info, res = this.setupResult, close = () => closeDialog();
    // While checking, the last answer of this session (same installed version) keeps the files changed here on screen.
    const lastKnown = /** @type {SetupState | null} */ (shared("setup.update"));
    const known = s && !s.error ? s : lastKnown?.current && lastKnown.current === this.local?.version ? lastKnown : null;
    const edited = known?.edited ?? [];
    const cur = s?.current ?? this.local?.version ?? "?", latest = s?.latest ?? cur;
    const files = s?.conflicts ?? [];
    const agent = (this.agentRun?.key === "setup" ? this.agentRun.agent : null) ?? this.resolvers()[0]?.name ?? "";
    /** @param {string} text */
    const ver = (text) => div().font_family(mono).text_size(14).text_color(th.foreground).child(text);
    const jump = () => h_flex().gap(8).items_center().font_family(mono).text_size(14).text_color(th.muted)
      .child(cur).child(icon("arrow-right", 13, th.dim)).child(div().text_color(th.accent).font_bold().child(latest));
    /** @param {Context} cx */
    const update = (cx) => { this.adding = null; this.runSetup(cx); };
    /** @param {{ busy?: boolean, off?: boolean, why?: string }} [opts] */
    const updateTo = (opts = {}) => button("mu-setup", s?.update ? t("inst.updateTo", { version: latest }) : t("setup.update"), update, { kind: "primary", ...opts });
    const closeBtn = () => button("mu-close", t("footer.close"), () => close(), {});
    // A note "Area: what changed" (French "Area : …") shows its area as a small label, the change beside it.
    /** @param {string} n */
    const noteLine = (n) => {
      const m = /^([^:]{2,40}?)\s?:\s+(.+)$/.exec(n);
      const text = div().flex_1().min_w(0).text_size(12.5).whitespace_normal().line_height("18px").child(m ? m[2][0].toUpperCase() + m[2].slice(1) : n);
      if (!m) return text;
      return h_flex().gap(8).items_start()
        .child(div().flex_none().mt(1).px(6).py(1).rounded(4).bg(`${th.foreground}0f`).text_size(11).font_semibold().text_color(th.muted).child(m[1]))
        .child(text);
    };
    const notes = (s?.update ? s.notes ?? [] : /** @type {VersionNotes[]} */ ([])).filter((v) => v.notes.length);
    /** @returns {Element[]} */
    const notesSec = () => (notes.length ? [sec(t("setup.whatChanges"), notes.map((v) => h_flex().gap(12).items_start()
      .child(div().flex_none().w(104).pt(1).font_family(mono).text_size(11.5).text_color(th.dim).child(v.version))
      .child(v_flex().flex_1().min_w(0).gap(6).children(v.notes.map(noteLine)))))] : []);
    /** @returns {Element[]} */
    const offerSec = () => (offer.length ? [sec(s.update ? t("setup.newWithVersion") : t("setup.offeredMods"),
      offer.map((m) => h_flex().gap(12).items_center().px(12).py(10).rounded(10).bg(`${th.foreground}0d`).border_1().border_color(`${th.accent}55`)
        .child(tile(modIcon(m.id), 28, th.accent))
        .child(v_flex().flex_1().min_w(0).gap(1).child(div().text_size(13).font_semibold().child(m.id)).child(div().text_size(11.5).text_color(th.dim).whitespace_normal().child(loc(m, "desc"))))),
      note(t("setup.offerNote")))] : []);
    /** @param {string} key the text's i18n key @returns {Element[]} */
    const editsSec = (key) => (edited.length ? [sec(t("setup.localEdits"), para(t(key, { n: edited.length })), fileLines(edited, "pencil-line"))] : []);
    /** @returns {Element[]} */
    const catLine = () => (catOthers ? [h_flex().id("mu-to-catalogue").flex_none().gap(8).items_center().cursor_pointer().text_color(th.dim).hover((st) => st.text_color(th.foreground))
      .on_click(() => openHerd()).child(icon("layout-grid", 13, th.dim)).child(div().text_size(11.5).child(t("setup.othersInCatalogueLine", { n: catOthers })))] : []);
    /** @param {string} name */
    const addedCard = (name) => {
      const e = cat.find((m) => m.id === name);
      return h_flex().flex_none().gap(12).items_center().px(12).py(10).rounded(10).bg(`${th.foreground}0d`).border_1().border_color(`${th.foreground}24`)
        .child(tile(modIcon(name), 28, th.accent))
        .child(v_flex().flex_1().min_w(0).gap(1).child(div().text_size(13).font_semibold().child(e?.label ?? name)).child(sub(t("row.installedActive")).truncate()))
        .child(u.mark("success", 14));
    };

    // One state at a time: { headline, tone, main, line, lineTone, blocks, actions, hint }.
    /** @type {PageState} */
    let v;
    const fixRow = () => h_flex().flex_none().gap(8).items_center()
      .child(fixButton("setup", (/** @type {string} */ a) => t("resolve.with", { agent: a }), t("resolve.withAgent")))
      .when(Boolean(this.agentRun?.key === "setup"), (el) => el.child(showAgent("mu-show-setup")));
    if (!info.present) v = { headline: t("inst.none"), tone: th.muted, main: null, line: t("inst.none"), blocks: [], actions: [closeBtn()] };
    else if (this.busy === "setup") {
      v = { headline: this.adding ? t("setup.installing", { mod: this.adding }) : t("setup.updating"), tone: th.working, main: s?.update ? jump() : ver(cur),
        line: t("setup.backupThenApply"), blocks: notesSec(), actions: [busyHint(), updateTo({ busy: true })] };
    } else if (applied) {
      const mine = [...this.added.keys()].filter((n) => this.added.get(n) === "setup");
      const version = res.version ?? cur;
      v = { headline: mine.length ? t("header.setupAppliedAdded", { n: mine.length, mods: mine.join(", ") }) : t("header.setupApplied"), tone: th.ansi2,
        main: ver(t("inst.applied", { version })), line: t("setup.appliedPane"),
        blocks: [...(mine.length ? [sec(t("setup.addedByVersion"), mine.map(addedCard))] : []), ...editsSec("inst.editsKept")], actions: [closeBtn()] };
    } else if (files.length && this.resolving("setup")) {
      v = { headline: t("inst.merging", { agent, n: files.length }), tone: th.ansi3, main: jump(), line: t("inst.mergingShort", { agent }), lineTone: th.ansi3,
        blocks: [message(th.ansi3, "working", t("inst.mergingFiles", { agent, files: files.join(", ") }), t("inst.mergingText", { agent })), ...agentPanel("setup"), ...notesSec()],
        actions: [updateTo({ off: true, why: t("inst.working", { agent }) })], hint: [t("inst.working", { agent }), "working"] };
    } else if (files.length && s?.merged) {
      v = { headline: t("inst.mergeReadyHead"), tone: th.accent, main: jump(), line: t("inst.mergeReady"), lineTone: th.ansi2,
        blocks: [message(th.ansi2, "success", t("inst.mergeReady"), t("inst.mergedText", { files: files.join(", ") })),
          ...(this.summaries.setup ? [sec(t("mod.agentSummary"), summaryOf(this.summaries.setup))] : []), ...notesSec()],
        actions: [updateTo()], hint: [t("inst.takesMerge")] };
    } else if (files.length) {
      v = { headline: t("inst.conflictHead", { n: files.length }), tone: th.ansi3, main: jump(), line: t("inst.mergeFirst", { n: files.length }), lineTone: th.ansi3,
        blocks: [message(th.ansi3, "warning", t("setup.localConflicts", { n: files.length }), t("setup.localConflictsText"), { extra: [fileLines(files, "git-merge", th.foreground), fixRow()] }), ...notesSec()],
        actions: [updateTo({ off: true, why: t("inst.mergeFirstWhy", { n: files.length }) })], hint: [t("inst.mergeFirstWhy", { n: files.length })] };
    } else if (res && !res.ok && !res.adding) {
      v = { headline: t("header.setupUpdateFailed"), tone: th.ansi1, main: ver(t("inst.installed", { version: cur })), line: t("row.failedNothingApplied"), lineTone: th.ansi1,
        blocks: [message(th.ansi1, "failed", t("setup.updateFailed"), res.error), ...editsSec("setup.localEditsLater")],
        actions: [closeBtn(), button("mu-setup-retry", t("setup.retry"), (/** @type {Context} */ cx) => this.runSetup(cx), { kind: "primary", icon: "rotate-ccw" })] };
    } else if (!s) {
      v = { headline: t("setup.checkingPublished"), tone: th.working, main: ver(t("inst.installed", { version: cur })), line: t("setup.checkingPublished"), lineTone: th.working,
        blocks: editsSec("setup.localEditsLater"), actions: [updateTo({ off: true, why: t("setup.checkingPublished") })] };
    } else if (s.error) {
      v = { headline: t("header.checkFailed"), tone: th.ansi1, main: ver(t("inst.installed", { version: cur })), line: t("inst.cantRead"), lineTone: th.ansi1,
        blocks: [message(th.ansi1, "failed", t("setup.cannotCheck"), s.error, { extra: [h_flex().child(button("mu-setup-check", t("setup.checkAgain"), (/** @type {Context} */ cx) => this.checkSetup(cx), { kind: "soft", sm: true, icon: "refresh-cw" }))] }),
          ...editsSec("setup.localEditsLater")], actions: [closeBtn()] };
    } else if (s.update || offer.length) {
      const lineParts = [notes.length > 1 ? t("setup.versions", { n: notes.length }) : null, offer.length ? t("setup.offered", { n: offer.length }) : null].filter(Boolean);
      v = { headline: s.update ? t("inst.available", { version: latest }) : t("header.newMods"), tone: th.accent, main: s.update ? jump() : ver(t("setup.upToDate", { version: cur })),
        line: lineParts.join(", "), blocks: [...notesSec(), ...offerSec(), ...editsSec(s.update ? "setup.localEditsText" : "setup.localEditsLater")],
        actions: s.update ? [...(this.catalogue.length ? [button("mu-open-cat", t("setup.openCatalogue"), () => openHerd(), { kind: "ghost", icon: "layout-grid" })] : []), updateTo()]
          : [button("mu-choose", t("setup.chooseInHerd"), () => openHerd(), { kind: "primary", icon: "layout-grid" })],
        hint: s.update ? [t("inst.backupFirst")] : null };
    } else {
      v = { headline: t("header.allUpToDate"), tone: th.muted, main: ver(t("setup.upToDate", { version: cur })), line: t("inst.checked", { when }),
        blocks: [...editsSec("setup.localEditsLater"), ...catLine()], actions: [closeBtn()] };
    }

    const hero = h_flex().flex_none().gap(14).items_center()
      .child(tile("package", 40, th.accent))
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(div().text_size(14).font_bold().child(HERD))
        .when(Boolean(v.main), (el) => el.child(v.main))
        .when(Boolean(v.line), (el) => el.child(sub(v.line, v.lineTone ?? th.dim).whitespace_normal())));
    const page = v_flex().id("mu-page").flex_1().min_h(0).overflow_y_scrollbar()
      .child(h_flex().flex_none().w_full().justify_center()
        .child(v_flex().flex_1().min_w(0).max_w(768).px(24).py(24).gap(20).child(hero).children(v.blocks)));
    const hint = v.hint ? hintOf(v.hint[0], v.hint[1]) : null;
    return frame(header(v.headline, v.tone), page, footerBar(this.busy === "setup" ? null : hint, ...v.actions));
  }
};
