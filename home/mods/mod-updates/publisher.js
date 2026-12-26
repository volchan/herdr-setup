import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { t } from "./i18n.js";

/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("./main.js").Row} Row */
/** @typedef {import("./main.js").Details} Details */
/** @typedef {import("./main.js").UpdateResult} UpdateResult */
/** @typedef {[string, import("gpui-kit").Color]} Tag a chip: its text and colour */
/**
 * What a mod's row and pane show.
 * @typedef {{ res?: UpdateResult, det?: Details, busy?: boolean, conflictFiles?: string[] | null, reviewed?: boolean, queued?: boolean,
 *   resolving?: boolean, stale?: boolean, state: string, meta: string | null, tag?: Tag | null }} ModInfo
 */

// The helper's own errors are "@code", worded here in the language shown; git's are shown as they are.
/** @param {string | undefined} e @returns {string | undefined} */
const helperText = (e) => (/^@\w+$/.test(e ?? "") ? t(`helper.${e.slice(1)}`) : e);

// "owner/repo", whatever the host (github.com, file:// for a local origin).
/** @param {string} repo @returns {string} */
const repoName = (repo) => repo.replace(/\.git$/, "").split("/").slice(-2).join("/");

// Mod updates on the computer that publishes the setup: the external mods it merges, list + detail. Mixed into
// ModUpdates (main.js), so `this` is the view.
export default {
  // ---------- publisher: the external mods, list + detail ----------
  /** @this {import("./main.js").default} @param {import("./main.js").Pieces} u @returns {Element} */
  renderPublisher(u) {
    const { th, k, close, mono, line, mark, icon, tile, chip, button, sub, para, lbl, sec, message, iconButton, footerBar, modIcon, note, rule, summaryOf, paneHead, fileLines, agentPanel, showAgent, agentIcon, fixButton, hintOf, busyHint, checkingNow, header, frame } = u;
    const conflicts = this.conflicting(), keys = this.order();
    /** @param {string} name */
    const rowOf = (name) => this.rows[name];
    const tracked = this.names.map(rowOf).filter(Boolean);
    const todo = tracked.filter((r) => r.fresh && r.update);
    const sel = keys.includes(this.sel) ? this.sel : keys[0] ?? null;
    // The selected mod's upstream code is on screen (its review or its conflict pane): that head counts as read.
    const selRow = rowOf(sel), selDet = this.details[sel];
    if (selRow?.fresh && selRow.update && !this.results[sel] && selDet?.diff && selDet.head === selRow.head && this.busy !== sel) this.seen.add(`${sel}@${selRow.head}`);
    const ready = todo.filter((r) => !conflicts.includes(r.name) && !this.results[r.name]?.ok && this.seen.has(`${r.name}@${r.head}`));
    const count = ready.length;
    const ar = this.agentRun;

    /** @type {Record<string, Tag>} */
    const ACTION = { "take upstream": [t("mod.action.new"), th.ansi2], merged: [t("mod.action.merged"), th.ansi4 ?? th.accent], same: [t("mod.action.same"), th.dim], "removed upstream": [t("mod.action.removed"), th.ansi3] };
    /** @param {string} l a diff line */
    const diffTone = (l) => {
      if (l.startsWith("+++") || l.startsWith("---") || l.startsWith("diff ") || l.startsWith("index ")) return th.dim;
      if (l.startsWith("+")) return th.ansi2;
      if (l.startsWith("-")) return th.ansi1;
      if (l.startsWith("@@")) return th.ansi4 ?? th.accent;
      return th.muted;
    };
    /** @param {Row} r @returns {string | null} */
    const knownMeta = (r) => {
      if (r.update) return t("meta.upstreamChanged", { n: r.upstream_changed });
      if (r.patched != null) return r.patched ? t("meta.patched", { n: r.patched }) : t("meta.sameAsOrigin");
      return null;
    };
    /** @param {Row} r @returns {ModInfo} */
    const modInfo = (r) => {
      const res = this.results[r.name], det = this.details[r.name], busy = this.busy === r.name;
      const conflictFiles = det?.conflicts?.length ? det.conflicts : res && !res.ok && res.conflicts?.length ? res.conflicts : null;
      const reviewed = this.seen.has(`${r.name}@${r.head}`);
      const queued = this.all && ready.includes(r) && !res && !busy;
      /** @type {string} */
      let state = "refresh", meta;
      /** @type {Tag | null} */
      let tag = null;
      if (busy) return { res, det, busy, state: "working", meta: t("row.running") };
      if (res?.ok) return { res, det, state: "success", meta: t("row.applied") };
      if (r.failed) return { res, det, state: "failed", meta: t("row.checkFailed") };
      if (this.resolving(r.name)) return { res, det, conflictFiles, resolving: true, state: "working", meta: t("row.resolving", { agent: ar.agent, files: (conflictFiles ?? []).join(", ") }) };
      if (!r.fresh) return { res, det, stale: true, state: "refreshing", meta: knownMeta(r) ?? t("row.checking"), tag: [t("chip.checking"), th.working] };
      if (!r.update && !res) return { res, det, state: "success", meta: knownMeta(r) };
      if (conflictFiles) { state = "warning"; meta = t("row.conflictOn", { files: conflictFiles.join(", ") }); }
      else if (res) { state = "failed"; meta = t("row.failedNothingApplied"); }
      else if (queued) { state = "queued"; meta = t("row.queued"); }
      else if (r.both > 0 && (!det || det.loading)) { state = "refreshing"; meta = t("row.lookingForConflicts"); }
      else {
        meta = det?.commits ? `${t("meta.commits", { n: det.commits.length })}, ${t("meta.files", { n: det.files.length })}` : t("meta.filesChanged", { n: r.upstream_changed });
        tag = reviewed ? [t("chip.reviewed"), th.ansi2] : [t("chip.toReview"), th.ansi3];
      }
      return { res, det, busy, conflictFiles, reviewed, queued, state, meta, tag };
    };

    // ---------- list ----------
    /** @param {string} key @param {string} state @param {string} name @param {string | null} meta @param {{ tag?: Tag | null, dim?: boolean }} [opts] */
    const row = (key, state, name, meta, { tag, dim } = {}) => {
      const on = key === sel;
      return h_flex().id(`mu-row-${key}`).flex_none().h(40).px(10).gap(10).rounded(8).cursor_pointer()
        .when(on, (el) => el.bg(`${th.accent}1f`)).when(!on, (el) => el.hover((st) => st.bg(th.hover ?? `${th.foreground}0d`)))
        .on_click((_e, cx) => this.select(key, cx))
        .child(mark(state, 14))
        .child(v_flex().flex_1().min_w(0)
          .child(div().text_size(13).font_semibold().truncate().text_color(dim ? th.muted : th.foreground).child(name))
          .child(sub(meta ?? "").truncate()))
        .when(Boolean(tag), (el) => el.child(chip(tag?.[0], tag?.[1])));
    };
    /** @param {string} name */
    const modRow = (name) => {
      const r = rowOf(name) ?? { name, fresh: false }, x = modInfo(r);
      return row(name, x.state, name, x.meta, { tag: x.tag, dim: x.stale });
    };
    const g = this.groups();
    let first = true;
    /** @param {string} text */
    const groupLabel = (text) => {
      const el = h_flex().flex_none().gap(6).items_center().px(10).pt(first ? 4 : 12).pb(4).child(lbl(text));
      first = false;
      return el;
    };
    /** @param {string[]} names @param {string} label @returns {Element[]} */
    const group = (names, label) => (names.length ? [groupLabel(label), ...names.map(modRow)] : []);
    const list = v_flex().flex_none().gap(2).pt(10)
      .children(group(g.todo, t("list.todo", { n: g.todo.length })))
      .children(group(g.failed, t("list.failed", { n: g.failed.length })))
      .children(group(g.done, t("list.done", { n: g.done.length })))
      .children(group(g.ok, t("list.upToDate", { n: g.ok.length })));

    // ---------- detail ----------
    /** @param {Row} r */
    const originLine = (r) => {
      const up = this.upstream?.[r.name];
      return h_flex().flex_none().gap(8).items_center().text_size(11.5).text_color(th.muted).when(Boolean(up), (el) => el.id(`mu-origin-${r.name}`).tooltip(up.repo))
        .child(icon("git-branch", 12, th.dim))
        .child(div().min_w(0).truncate().font_family(mono).child(up ? `${repoName(up.repo)} · ${up.path}` : t("mod.unknown")))
        .child(sub(t("mod.copiedFrom", { sha: (r.base ?? up?.base ?? "").slice(0, 7) || "?" })).flex_none());
    };
    /** @param {Row} r @returns {Element[]} */
    const originSecs = (r) => [sec(t("mod.origin"), originLine(r)),
      ...(r.patched != null ? [sec(t("mod.setupChanges"), para(r.patched ? t("mod.patchedFiles", { n: r.patched }) : t("mod.noPatch")))] : [])];
    /** @param {Details} d */
    const commitsOf = (d) => {
      const shown = d.commits.slice(0, 6);
      return [...shown.map((c) => h_flex().gap(10).items_start().text_size(12.5)
        .child(div().flex_none().w(58).pt(1).font_family(mono).text_size(11).text_color(th.dim).child(c.sha))
        .child(div().flex_1().min_w(0).truncate().child(c.subject))
        .child(div().flex_none().text_size(11.5).text_color(th.dim).child(c.date))),
        ...(d.commits.length > shown.length ? [sub(t("mod.andOthers", { n: d.commits.length - shown.length }))] : [])];
    };
    /** @param {Details} d */
    const filesOf = (d) => v_flex().flex_none().gap(2).children(d.files.slice(0, 12).map((f) => {
      const [text, color] = f.action.startsWith("CONFLICT") ? [t("mod.action.conflict"), th.ansi1] : (ACTION[f.action] ?? [f.action, th.dim]);
      return h_flex().gap(8).items_center().py(3)
        .child(div().flex_1().min_w(0).truncate().font_family(mono).text_size(12).child(f.file))
        .child(div().flex_none().text_size(11).font_semibold().text_color(color).child(text));
    })).when(d.files.length > 12, (el) => el.child(sub(t("mod.andOthers", { n: d.files.length - 12 }))));
    // Commits and files side by side, so the diff comes higher.
    /** @param {Details} d */
    const changes = (d) => h_flex().flex_none().gap(24).items_start()
      .child(v_flex().flex_1().min_w(0).child(sec(d.commits.length ? t("mod.whatChangesCount", { commits: t("meta.commits", { n: d.commits.length }) }) : t("mod.whatChanges"), d.commits.length ? commitsOf(d) : [sub(t("mod.noCommit"))])))
      .child(v_flex().w(300).flex_none().child(sec(t("mod.files"), filesOf(d))));
    /** @param {Details} d @param {string} label @param {boolean} reviewed @param {string} footnote */
    const diffBlock = (d, label, reviewed, footnote) => v_flex().flex_none().gap(8)
      .child(h_flex().flex_none().gap(8).items_center().child(lbl(label).flex_1())
        .when(reviewed, (el) => el.child(h_flex().gap(5).items_center().text_size(11.5).text_color(th.ansi2).child(icon("eye", 13, th.ansi2)).child(t("mod.reviewed")))))
      .child(v_flex().flex_none().px(10).py(8).rounded(8).bg(th.background).border_1().border_color(line)
        .child(v_flex().flex_none().font_family(mono).text_size(11).line_height("16px")
          .children((d.diff ?? []).map((l) => div().whitespace_normal().text_color(diffTone(l)).child(l || " ")))
          .when(!d.diff?.length, (el) => el.child(sub(t("mod.noCodeChange"))))
          .when(d.diff_more > 0, (el) => el.child(div().mt(4).text_color(th.dim).child(t("mod.moreLines", { n: d.diff_more }))))))
      .child(sub(footnote).flex_none().whitespace_normal());
    /** @returns {Element[]} */
    const done = () => {
      const items = Object.entries(this.results).filter(([, r]) => r?.ok).map(([name, r]) => [name, t("setup.modApplied", { files: t("meta.files", { n: r.files }) })]);
      if (!items.length) return [];
      return [rule(), sec(t("setup.alreadyApplied"), items.map(([name, text]) => h_flex().gap(10).items_center().text_size(12.5)
        .child(mark("success", 13)).child(div().font_semibold().child(name)).child(div().flex_1().min_w(0).truncate().text_color(th.muted).child(text))))];
    };
    // A mod's pane: it scrolls with the rest of the detail, its diff at full length.
    /** @param {Row} r @returns {Element[]} */
    const modPane = (r) => {
      const x = modInfo(r), { res, det } = x;
      /** @param {Context} cx */
      const recheck = (cx) => this.checkMods(cx, this.names.filter((n) => this.cacheOf(n) === this.cacheOf(r.name) && (n === r.name || this.rows[n]?.failed)));
      if (r.failed && !x.busy && !res) {
        const known = knownMeta(r);
        return [paneHead(r.name, para(t("mod.checkFailed"), th.ansi1), button(`mu-recheck-${r.name}`, t("mod.retry"), recheck, { kind: "soft", icon: "rotate-ccw", off: Boolean(r.checking) }), "failed"),
          message(th.ansi1, "failed", t("mod.originDown"), t("mod.originDownText", { repo: this.upstream?.[r.name]?.repo ? repoName(this.upstream[r.name].repo) : r.name }), { detail: helperText(r.failed) }),
          ...(known ? [sec(t("mod.lastKnown"), h_flex().gap(8).items_center().child(mark(r.update ? "refresh" : "success", 13)).child(para(t("mod.lastKnownKept", { known }))))] : []),
          ...originSecs(r)];
      }
      if (x.resolving) return [paneHead(r.name, para(t("mod.agentMerging", { agent: ar.agent }), th.working), null, "working"), ...agentPanel(r.name)];
      if (x.stale) {
        return [paneHead(r.name, para(t("mod.checkingOrigin"), th.working), null, "refreshing"),
          ...(r.patched != null ? [message(th.working, "refreshing", t("mod.lastKnownShown"), [knownMeta(r), t("mod.lastKnownShownText")].filter(Boolean).join(". "))] : []), ...originSecs(r)];
      }
      if (!r.update && !res) return [paneHead(r.name, t("mod.upToDate"), null, "success"), ...originSecs(r)];
      const parts = [t("meta.upstreamChanged", { n: r.upstream_changed }),
        r.patched ? t("meta.patchedKept", { n: r.patched }) : null,
        r.both ? t("meta.bothSides", { n: r.both }) : null].filter(Boolean).join(", ");
      if (x.busy) return [paneHead(r.name, t("mod.updating"), null, "working"), para(t("mod.updatingText"))];
      if (res?.ok) return [paneHead(r.name, t("mod.filesUpdated", { n: res.files }), null, "success"),
        ...(res.backup ? [sec(t("mod.backupKept"), div().font_family(mono).text_size(11.5).text_color(th.muted).whitespace_normal().child(res.backup))] : [])];
      if (x.queued) return [paneHead(r.name, t("mod.queued"), null, "queued")];
      if (x.conflictFiles) {
        const hasAgent = this.resolvers().length > 0;
        const items = [paneHead(r.name, para(t("mod.conflictOn", { files: x.conflictFiles.join(", ") }), th.ansi3), null, "warning"),
          hasAgent ? div().max_w(620).child(para(t("resolve.text", { agent: this.resolvers()[0].name })))
            : h_flex().gap(8).items_center().child(mark("info", 13)).child(sub(t("resolve.noAgentWhy")).text_size(12.5)),
          h_flex().flex_none().gap(8).items_center()
            .child(fixButton(r.name, (agent) => t("resolve.merge", { mod: r.name, agent }), t("resolve.mergeWithAgent", { mod: r.name })))
];
        if (res) items.push(sub(t("mod.setAsideIn", { path: `~/.config/herdr-app/.merge/${r.name}` })).font_family(mono));
        if (!det?.diff) return items;
        return [...items, originLine(r), changes(det), diffBlock(det, t("mod.originCode"), false, t("mod.conflictFootnote"))];
      }
      if (res) {
        const retry = button(`mu-retry-${r.name}`, t("mod.retry"), (/** @type {Context} */ cx) => { delete this.results[r.name]; if (x.reviewed) this.updateMods([r.name], cx); else this.fetchFor(r.name, cx); cx.notify(); }, { kind: "soft", icon: "rotate-ccw", off: Boolean(this.busy), why: t("footer.busyWhy") });
        return [paneHead(r.name, para(t("mod.failed"), th.ansi1), retry, "failed"),
          message(th.ansi1, "failed", t("mod.updateStopped"), helperText(res.error) ?? t("mod.unknownError")),
          para(t("mod.backupUnused")), ...done()];
      }
      if (!det || det.loading) return [paneHead(r.name, parts, button(`mu-${r.name}`, t("mod.readingCode"), () => {}, { busy: true })), originLine(r), sub(t("mod.readingOriginCode"))];
      if (det.error) return [paneHead(r.name, parts, null, "failed"), message(th.ansi1, "failed", t("mod.cannotReadCode"), det.error)];
      const go = button(`mu-${r.name}`, t("mod.update"), (/** @type {Context} */ cx) => this.updateMods([r.name], cx), { kind: "soft", off: Boolean(this.busy) || !x.reviewed, why: this.busy ? t("footer.busyWhy") : t("mod.codeFirstWhy") });
      return [paneHead(r.name, parts, go), originLine(r), changes(det), diffBlock(det, t("mod.codeToMerge"), x.reviewed, t("mod.mergeFootnote"))];
    };
    const items = sel ? modPane(selRow ?? { name: sel, fresh: false }) : [];
    if (sel && this.summaries[sel] && !this.resolving(sel)) items.push(rule(), sec(t("mod.agentSummary"), summaryOf(this.summaries[sel])));
    if (this.error) items.unshift(message(th.ansi1, "failed", t("error.cannotReadState"), this.error));
    // With the agent's console, the pane is the window's height and the console takes what's left, scrolling itself.
    const consoleHere = this.agentRun?.key === sel;
    const detail = v_flex().id(`mu-detail-${sel}`).flex_1().min_w(0).h_full().when(consoleHere, (el) => el.overflow_hidden()).when(!consoleHere, (el) => el.overflow_y_scrollbar())
      .child(v_flex().flex_none().px(24).py(20).gap(18).when(consoleHere, (el) => el.h_full()).children(items));

    // ---------- header ----------
    const okN = Object.values(this.results).filter((r) => r?.ok).length;
    const failN = Object.values(this.results).filter((r) => r && !r.ok && !r.conflicts?.length).length;
    const waiting = todo.filter((r) => !this.results[r.name] && this.busy !== r.name).length;
    const available = todo.length;
    const failedChecks = tracked.filter((r) => r.failed).length;
    const fixing = conflicts.find((n) => this.resolving(n));
    let headline = t("header.allUpToDate"), tone = th.muted;
    if (this.error) { headline = t("header.checkFailed"); tone = th.ansi1; }
    else if (this.busy || okN || failN) {
      headline = [okN ? t("header.applied", { n: okN }) : null, failN ? t("header.failures", { n: failN }) : null, this.busy ? t("header.oneRunning") : null,
        !this.busy && waiting ? t("header.remaining", { n: waiting }) : null].filter(Boolean).join(", ");
      tone = this.busy ? th.working : failN ? th.ansi1 : th.ansi2;
    } else if (checkingNow) {
      headline = todo.length ? t("header.foundChecking", { n: todo.length }) : t("header.checkingItems", { n: this.batch.total });
      tone = todo.length ? th.accent : th.working;
    } else if (conflicts.length) {
      const other = available - conflicts.length, left = conflicts.length - (fixing ? 1 : 0);
      headline = [fixing ? t("header.resolving", { agent: ar.agent, mod: fixing }) : null, left ? t("header.conflicts", { n: left }) : null,
        other > 0 ? t("header.ready", { n: other }) : null, failedChecks ? t("header.checksFailed", { n: failedChecks }) : null].filter(Boolean).join(", "); tone = th.ansi3;
    } else if (available || failedChecks) {
      headline = [available ? t("header.available", { n: available }) : null, failedChecks ? t("header.checksFailed", { n: failedChecks }) : null].filter(Boolean).join(", ");
      tone = available ? th.accent : th.ansi3;
    }

    // ---------- footer ----------
    const unread = todo.filter((r) => !conflicts.includes(r.name) && !this.results[r.name] && !this.seen.has(`${r.name}@${r.head}`)).map((r) => r.name);
    /** @type {string[]} */
    const hints = [];
    if (unread.length) hints.push(t("footer.unread", { n: unread.length, mods: unread.join(", ") }));
    if (conflicts.length && count) hints.push(t("footer.setAside", { n: conflicts.length, mods: conflicts.join(", ") }));
    if (!hints.length && count) hints.push(t("footer.allReviewed"));
    if (!hints.length && checkingNow) hints.push(t("footer.foundAddedHere"));
    const calm = !this.busy && !checkingNow && count === 0 && unread.length === 0;
    const footer = footerBar(this.busy ? busyHint() : hints.length ? hintOf(hints.join(", ")) : null,
      calm ? button("mu-close", t("footer.close"), () => close(), {})
        : button("mu-all", count && !this.busy ? t("footer.updateAllCount", { n: count }) : t("footer.updateAll"), (/** @type {Context} */ cx) => this.updateMods(ready.map((r) => r.name), cx),
          { kind: "primary", off: Boolean(this.busy) || count === 0, why: this.busy ? t("footer.busyWhy") : t("footer.reviewWhy") }));

    return frame(header(headline, tone),
      h_flex().flex_1().min_h(0).items_stretch()
        .child(v_flex().id("mu-list").w(300).h_full().flex_none().px(8).pb(10).bg(`${th.background}80`).border_r(1).border_color(line).overflow_y_scrollbar().child(list))
        .child(detail),
      footer);
  }
};
