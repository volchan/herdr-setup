// Day editor: one card per project (task, quantity, comment and its suggestion), saved through the panel.
import { div } from "gpui-kit";
import { v_flex, h_flex, Scrollbar, TextareaState, Textarea } from "gpui-base";
import { theme, props, shared, setShared, checking, window } from "herdr";
import {
  QTYS, QTY_LABELS, lockOf, TODAY, STYLES, round, fmt, today, dayName, longDay, isoWeek, isLeave, dataOf, setStatus, statusOf, statusText,
  modeOf, commitsOn, runPy, placesOf, split, rowsKey, todoDays, dayKind, tint, errorOf,
} from "./data.js";
import { t as tr, loadStrings } from "./i18n.js";
import { icon, stateIcon, button, iconButton, segmented, dropdown, menuList } from "./ui.js";

/** @typedef {import("./main.js").default} Timesheet */
/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("gpui-kit").AsyncContext} AsyncContext */
/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {import("gpui-kit").ClickEvent} ClickEvent */
/** @typedef {import("./data.js").Theme} Theme */
/** @typedef {import("./data.js").TimesheetData} TimesheetData */
/** @typedef {import("./data.js").Row} Row */
/** @typedef {import("./data.js").Proposal} Proposal */
/** @typedef {import("./data.js").SaveStatus} SaveStatus */
/** A project card being edited: its comment lives in a textarea. @typedef {{ taskId: string | null, qty: number, field: TextareaState }} EditRow */
/**
 * The day editor's fields, set in initEditor.
 * @typedef {object} EditorState
 * @property {import("gpui-kit").FocusHandle} focus
 * @property {Record<string, EditRow[]>} edits day -> rows being edited, kept while moving between days
 * @property {boolean} confirmClear the "delete all" button asks again
 * @property {Record<string, { text: string, n: number }>} suggested "taskId|day" -> a suggestion asked from the editor
 * @property {Record<string, boolean>} suggesting
 * @property {Record<string, string>} suggestError
 * @property {string} day the shown day
 * @property {number} dataAt the `at` of the data the rows come from
 * @property {((cx: Context) => void) | null} submit what ⌘ / Ctrl Entrée does
 */

export const EDITOR = {
  /** @this {Timesheet} @param {AsyncContext} cx @returns {void} */
  initEditor(cx) {
    this.focus = cx.focus_handle();
    this.edits = {}; // day -> rows being edited, kept while moving between days
    this.confirmClear = false;
    this.suggested = {}; this.suggesting = {}; this.suggestError = {}; // "taskId|day" -> a suggestion asked from the editor
    this.show(props().day);
    this.focus.focus();
    // Textareas can't be made during render: new data (after a save) is picked up here.
    cx.timer.every(1000, (cx) => { if (this.syncData()) cx.notify(); });
    // A dialog opened before the panel read its strings: the comment fields get their placeholder once they come.
    if (!checking() && !tr("editor.commentPlaceholder")) cx.spawn(async (cx) => {
      await loadStrings();
      for (const day of Object.keys(this.edits)) this.fill(this.rows(day), day);
      cx.notify();
    });
  },

  /** @this {Timesheet} @param {string | undefined} value @returns {TextareaState} */
  field(value) {
    const f = TextareaState.new({ placeholder: tr("editor.commentPlaceholder"), value: value ?? "" });
    f.set_auto_grow(2, 6);
    f.on("change", (_e, cx) => cx.notify());
    return f;
  },

  /** @this {Timesheet} @param {string} day @returns {Row[]} */
  saved(day) { return (dataOf().entries?.[day] ?? []).map((e) => ({ taskId: e.taskId, qty: e.qty, comment: e.comment ?? "" })); },

  // What an empty day starts from: its draft, else one row per project with commits, else the default task.
  /** @this {Timesheet} @param {string} day @returns {Row[]} */
  startRows(day) {
    const d = dataOf();
    if (d.locked?.includes(day) || !d.openDays.includes(day)) return [];
    if (d.drafts?.[day]?.length) return d.drafts[day];
    const projs = d.projects?.[day] ?? {};
    const ids = Object.keys(projs).filter((id) => modeOf(id) === "auto" && d.tasks?.some((x) => x.taskId === id)).sort((a, b) => projs[b].n - projs[a].n).slice(0, 4);
    if (ids.length) { const q = split(ids.map((id) => projs[id].n)); return ids.map((id, i) => ({ taskId: id, qty: q[i], comment: projs[id].text ?? "" })); }
    return d.defaultTask ? [{ taskId: d.defaultTask.taskId, qty: 1, comment: "" }] : [];
  },

  /** @this {Timesheet} @param {Row[]} rows @param {string} [day] @returns {void} */
  fill(rows, day) {
    if (day === undefined) day = this.day;
    (this.edits[day] ?? []).forEach((r) => r.field.release());
    this.edits[day] = rows.map((r) => ({ taskId: r.taskId, qty: r.qty, field: this.field(r.comment) }));
  },

  /** @this {Timesheet} @param {string} day @returns {void} */
  show(day) {
    this.day = day; this.openDrop = null; this.confirmClear = false; this.dataAt = dataOf().at;
    if (!this.edits[day]) { const saved = this.saved(day); this.fill(saved.length ? saved : this.startRows(day), day); }
  },

  /** @this {Timesheet} @param {string} [day] @returns {Row[]} */
  rows(day) {
    if (day === undefined) day = this.day;
    return (this.edits[day] ?? []).map((r) => ({ taskId: r.taskId, qty: r.qty, comment: r.field.value().trim() }));
  },
  /** @this {Timesheet} @param {string} [day] @returns {boolean} */
  dirty(day) {
    if (day === undefined) day = this.day;
    return Boolean(this.edits[day]) && rowsKey(this.rows(day)) !== rowsKey(this.saved(day));
  },
  /** @param {Row[]} rows @returns {boolean} */
  valid(rows) { return rows.every((r) => r.taskId && r.qty > 0) && rows.reduce((s, r) => s + r.qty, 0) <= 1.0001; },

  // New data (after a save): untouched days are reloaded from it.
  /** @this {Timesheet} @returns {boolean} whether new data came */
  syncData() {
    const d = dataOf();
    if (d.at === this.dataAt) return false;
    this.dataAt = d.at;
    for (const day of Object.keys(this.edits)) {
      if (!this.dirty(day)) { this.edits[day].forEach((r) => r.field.release()); delete this.edits[day]; }
    }
    if (!this.edits[this.day]) this.show(this.day);
    return true;
  },

  // The panel runs the save: closing a dialog would cancel its tasks.
  /** @this {Timesheet} @param {Context} cx @returns {void} */
  save(cx) {
    const rows = this.rows();
    if (!this.valid(rows)) return;
    setStatus(this.day, "saving");
    setShared("timesheet.request", { id: Date.now(), kind: "save", day: this.day, rows });
    this.confirmClear = false;
    cx.notify();
  },

  // A new comment from that day's commits, written now (the cached one is skipped).
  /** @this {Timesheet} @param {string} day @param {string} taskId @param {Context} cx @returns {void} */
  suggest(day, taskId, cx) {
    const key = `${taskId}|${day}`;
    if (this.suggesting[key]) return;
    this.suggesting[key] = true; delete this.suggestError[key]; cx.notify();
    cx.spawn(async (cx) => {
      try {
        const lines = await commitsOn(taskId, day);
        /** @type {import("./data.js").PyAnswer} */
        const r = lines.length ? await runPy(["suggest", JSON.stringify({ key, lines, place: placesOf()[taskId] ?? {} })], 300000) : { error: tr("editor.noCommit") };
        if (r.error || !r.text) this.suggestError[key] = r.error ?? tr("editor.noSuggestion");
        else this.suggested[key] = { text: r.text, n: lines.length };
      } catch (e) { this.suggestError[key] = String(e); }
      delete this.suggesting[key];
      cx.notify();
    });
  },

  /** @this {Timesheet} @param {number} delta @param {Context} cx @returns {void} */
  move(delta, cx) {
    const days = dataOf().days, i = days.indexOf(this.day) + delta;
    if (i >= 0 && i < days.length) { this.show(days[i]); cx.notify(); }
  },

  /** @this {Timesheet} @returns {string | null} */
  nextTodo() {
    return todoDays(dataOf()).find((x) => x !== this.day && !(this.edits[x] && !this.dirty(x) && this.rows(x).length)) ?? null;
  },

  /** @param {string | null} taskId @returns {string} */
  label(taskId) {
    const d = dataOf();
    return d.tasks?.find((x) => x.taskId === taskId)?.label
      ?? Object.values(d.entries ?? {}).flat().find((e) => e.taskId === taskId)?.label ?? tr("editor.pickProject");
  },

  /** @this {Timesheet} @param {string} day @param {string | null} taskId @returns {Proposal | null} */
  proposal(day, taskId) {
    return modeOf(taskId) === "auto" ? this.suggested[`${taskId}|${day}`] ?? dataOf().projects?.[day]?.[taskId] ?? null : null;
  },

  /** @this {Timesheet} @param {Context} cx @returns {void} */
  addRow(cx) {
    const d = dataOf(), rows = this.edits[this.day], used = new Set(rows.map((r) => r.taskId));
    const left = round(Math.max(0.25, 1 - rows.reduce((s, r) => s + r.qty, 0)));
    const withCommits = Object.keys(d.projects?.[this.day] ?? {}).find((id) => modeOf(id) === "auto" && !used.has(id) && d.tasks?.some((x) => x.taskId === id));
    const task = d.tasks?.find((x) => x.taskId === withCommits) ?? d.tasks?.find((x) => !used.has(x.taskId) && !isLeave(x.label)) ?? d.tasks?.[0];
    rows.push({ taskId: task?.taskId ?? null, qty: Math.min(1, left), field: this.field(task ? this.proposal(this.day, task.taskId)?.text : "") });
    this.openDrop = `task-${rows.length - 1}`;
    cx.notify();
  },

  // The editor's state word for the day, at the top right.
  /** @param {TimesheetData} d @param {string} day @param {number} total @param {boolean} dirty @param {SaveStatus | undefined} st @returns {[string | null, string]} icon, word */
  dayState(d, day, total, dirty, st) {
    if (d.locked?.includes(day)) return ["lock", lockOf(d.status?.[day.slice(0, 7)]) ?? tr("state.locked")];
    if (!d.openDays.includes(day)) return [null, tr("state.holiday")];
    if (dirty) return [null, st === "saved" && shared("timesheet.loading") ? tr("state.refreshing") : tr("state.unsaved")];
    const v = d.declared?.[day] ?? 0;
    if (v >= 0.999) return [null, tr("state.declared")];
    return [null, v > 0 ? tr("state.incomplete") : tr("state.toEnter")];
  },

  // One box for a project's suggestion, whatever the day holds: used (folded), to use, or none yet (the day has a comment).
  /** @this {Timesheet} @param {Theme} t @param {string} day @param {EditRow} r @param {Proposal} pr @param {number} k @returns {Element} */
  suggestionCard(t, day, r, pr, k) {
    const key = `${r.taskId}|${day}`, busy = Boolean(this.suggesting[key]), err = this.suggestError[key];
    const comment = r.field.value().trim(), used = Boolean(pr.text) && comment === pr.text.trim(), n = tr("suggest.commits", { n: pr.n });
    let title = tr("suggest.thatDay", { commits: n }), again = comment ? tr("suggest.again") : tr("suggest.propose");
    if (pr.text) { title = used ? tr("suggest.used", { commits: n }) : tr("suggest.proposal", { commits: n }); again = tr("suggest.redo"); }
    const againEl = busy ? h_flex().gap(5).items_center().child(stateIcon(t, "working", 11)).child(div().text_size(11.5).text_color(t.accent).child(tr("suggest.writing")))
      : div().id(`again-${k}`).flex_none().text_size(11.5).font_semibold().text_color(t.accent).cursor_pointer()
        .hover((s) => s.text_color(t.foreground)).on_click((_e, cx) => this.suggest(day, r.taskId, cx)).child(again);
    return v_flex().gap(6).p(10).rounded(8).bg(tint(t.accent, "14")).border_1().border_color(tint(t.accent, "55"))
      .child(h_flex().gap(8).items_center()
        .child(icon("sparkles", 13, t.accent))
        .child(div().flex_1().min_w(0).truncate().text_size(11.5).font_semibold().text_color(t.accent).child(title))
        .child(againEl)
        .when(Boolean(pr.text) && !used && !busy, (el) => el.child(button(t, `use-${k}`, comment ? tr("suggest.replace") : tr("suggest.use"),
          (_e, cx) => { r.field.set_value(pr.text); cx.notify(); }, { variant: "accent", h: 24 }))))
      .when(Boolean(pr.text) && !used, (el) => el.child(div().whitespace_normal().text_size(12).line_height(1.45).text_color(t.foreground).child(pr.text)))
      .when(!pr.text && !err, (el) => el.child(div().whitespace_normal().text_size(11.5).text_color(t.dim)
        .child(comment ? tr("suggest.hasComment") : tr("suggest.none"))))
      .when(Boolean(err), (el) => el.child(div().whitespace_normal().text_size(11.5).text_color(t.blocked).child(err)));
  },

  /** @this {Timesheet} @param {Theme} t @param {TimesheetData} d @param {string} day @param {EditRow[]} rows @param {EditRow} r @param {number} k @returns {Element} */
  projectCard(t, d, day, rows, r, k) {
    const groups = [...new Set((d.tasks ?? []).map((x) => x.group))];
    /** @param {import("./data.js").Task} x @returns {Element} */
    const option = (x) => h_flex().id(`opt-${k}-${x.taskId}`).h(28).px(10).gap(8).items_center().rounded(6).cursor_pointer().hover((s) => s.bg(t.surface))
      .on_click((_e, cx) => {
        r.taskId = x.taskId; this.openDrop = null;
        const pr = this.proposal(day, x.taskId)?.text;
        if (pr && !r.field.value().trim()) r.field.set_value(pr);
        cx.notify();
      })
      .child(div().w(13).flex_none().when(x.taskId === r.taskId, (el) => el.child(icon("check", 13, t.accent))))
      .child(div().flex_1().min_w(0).truncate().text_size(12.5).child(x.label));
    const trigger = h_flex().id(`pick-${k}`).h(30).flex_1().min_w(0).px(10).gap(6).items_center().rounded(7).bg(t.canvas ?? t.background)
      .border_1().border_color(this.openDrop === `task-${k}` ? t.accent : t.input ?? t.border).cursor_pointer().hover((s) => s.border_color(t.accent))
      .child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(r.taskId ? t.foreground : t.dim).child(this.label(r.taskId)))
      .child(icon("chevron-down", 13, t.dim));
    const list = menuList(t, 420).children(groups.flatMap((g) => [div().px(10).pt(6).pb(2).text_size(10).font_semibold().text_color(t.dim).child(g.toUpperCase()),
      ...d.tasks.filter((x) => x.group === g).map(option)]));
    const q = round(r.qty), qtys = QTYS.includes(q) ? QTYS : [...QTYS, q];
    const pr = this.proposal(day, r.taskId);
    return v_flex().px(12).py(10).gap(8).rounded(10).border_1().border_color(tint(t.foreground, "1a"))
      .child(h_flex().gap(8).items_center()
        .child(dropdown(this, `task-${k}`, trigger, list).flex_1().min_w(0))
        .child(segmented(t, `q-${k}`, qtys.map((v) => [v, QTY_LABELS()[v] ?? fmt(v)]), q, (v, cx) => { r.qty = v; cx.notify(); }, { w: 40 }))
        .child(iconButton(t, `rm-${k}`, "x", (_e, cx) => { rows.splice(k, 1)[0].field.release(); this.openDrop = null; cx.notify(); })))
      .child(div().id(`c-${k}`).w_full().px(10).py(6).rounded(8).bg(t.canvas ?? t.background).border_1().border_color(t.input ?? t.border)
        .on_mouse_down("left", () => r.field.focus())
        .child(Textarea.new(r.field).w_full().text_size(12.5).text_color(t.foreground)))
      .when(Boolean(pr?.n), (el) => el.child(this.suggestionCard(t, day, r, pr, k)));
  },

  /** @this {Timesheet} @returns {Element} */
  renderEditor() {
    const t = /** @type {Theme} */ (theme()), d = dataOf(), day = this.day, now = today(), warn = t.blocked, styles = STYLES(t);
    const locked = d.locked?.includes(day), open = d.openDays.includes(day), rows = this.edits[day] ?? [], values = this.rows();
    const total = round(values.reduce((s, r) => s + r.qty, 0)), dirty = this.dirty(), valid = this.valid(values);
    const st = statusOf(day), busy = st === "saving";
    const days = d.days, i = days.indexOf(day);

    /** @param {string} x @returns {Element} */
    const dayChip = (x) => v_flex().id(`wk-${x}`).w(54).py(4).flex_none().items_center().rounded(8).cursor_pointer()
      .when(x === day, (el) => el.bg(t.surface).border_1().border_color(t.border)).hover((s) => s.bg(t.surface))
      .on_click((_e, cx) => { this.show(x); cx.notify(); })
      .child(div().text_size(10).text_color(t.dim).child(dayName(x).split(" ")[0]))
      .child(div().text_size(13).font_semibold().text_color(x === now ? TODAY : t.foreground).child(String(Number(x.slice(8)))))
      .child(div().mt(2).w(18).h(3).rounded(2).bg(styles[dayKind(d, x, now)].line))
      .when(Boolean(this.edits[x] && this.dirty(x)), (el) => el.tooltip(tr("editor.modified")));
    const [dayIcon, stateText] = this.dayState(d, day, total, dirty, st);
    const stateColor = locked ? t.muted : !open ? t.foreground : stateText === tr("state.declared") ? t.ansi2 : warn;
    const next = this.nextTodo(), week = days.slice(i - (i % 5), i - (i % 5) + 5);
    let left = tr("editor.left", { n: fmt(round(1 - total)) }), leftColor = total > 0 ? t.working : t.dim;
    if (total >= 0.999) { left = tr("editor.fullDay"); leftColor = t.ansi2; }
    if (total > 1.0001) { left = tr("editor.tooMuch", { n: fmt(round(total - 1)) }); leftColor = warn; }
    const top = v_flex().gap(10)
      .child(h_flex().id("ed-head").mt(-14).mx(-16).pt(14).px(16).gap(6).items_center()
        .child(div().size(28).flex_none().mr(4).rounded(8).bg(tint(t.accent, "26")).flex().items_center().justify_center().child(icon("calendar", 15, t.accent)))
        .child(div().text_size(14.5).font_semibold().child(longDay(day)))
        .child(iconButton(t, "prev", "chevron-left", (_e, cx) => this.move(-1, cx), { off: i <= 0, size: 24, iconSize: 13 }).on_mouse_down("left", (_e, cx) => cx.stop_propagation()))
        .child(iconButton(t, "next", "chevron-right", (_e, cx) => this.move(1, cx), { off: i >= days.length - 1, size: 24, iconSize: 13 }).on_mouse_down("left", (_e, cx) => cx.stop_propagation()))
        .child(div().flex_1())
        .child(h_flex().gap(5).items_center().px(8).py(2).rounded(6).text_size(11).font_semibold()
          .bg(tint(locked ? t.dim : !open ? styles.holiday.line : stateColor, "30")).text_color(stateColor)
          .when(Boolean(dayIcon), (el) => el.child(icon(dayIcon, 11, t.muted))).child(stateText))
        .child(div().id("ed-total").font_family("JetBrainsMono Nerd Font").text_size(12).text_color(total > 1.0001 ? warn : t.dim).tooltip(left).child(tr("editor.total", { n: fmt(total) })))
        .child(div().id("x-close").flex_none().px(5).rounded(5).border_1().border_color(tint(t.foreground, "24")).cursor_pointer().font_family("JetBrainsMono Nerd Font").text_size(10.5).text_color(t.dim)
          .hover((s) => s.text_color(t.foreground)).tooltip(tr("editor.close")).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => this.closeModal()).child(tr("editor.esc"))))
      .child(h_flex().gap(4).items_center()
        .child(div().text_size(11).text_color(t.dim).w(40).child(tr("date.week", { n: isoWeek(day) })))
        .children(week.map(dayChip))
        .child(div().flex_1())
        .when(Boolean(next), (el) => el.child(h_flex().id("next-todo").gap(3).items_center().text_size(11.5).font_semibold().text_color(t.accent).cursor_pointer()
          .hover((s) => s.opacity(0.8)).on_click((_e, cx) => { this.show(next); cx.notify(); })
          .child(tr("editor.next", { day: dayName(next) })).child(icon("chevron-right", 13, t.accent)))));

    /** @param {Row} r @returns {Element} */
    const readCard = (r) => v_flex().p(10).gap(4).rounded(10).border_1().border_color(t.border).bg(t.surface)
      .child(h_flex().gap(8).child(div().flex_1().min_w(0).truncate().text_size(12.5).font_semibold().child(this.label(r.taskId))).child(div().text_size(12.5).font_semibold().child(tr("unit.days", { n: fmt(r.qty) }))))
      .child(div().whitespace_normal().text_size(12).text_color(r.comment ? t.muted : t.dim).child(r.comment || tr("editor.noComment")));
    /** @param {Row[]} rows @returns {(e: ClickEvent, cx: Context) => void} */
    const fill = (rows) => (_e, cx) => { this.fill(rows); cx.notify(); };
    const prevDay = days.slice(0, i).reverse().find((x) => (d.entries?.[x] ?? []).some((e) => !isLeave(e.label)));
    const leaveTask = d.tasks?.find((x) => /cong[ée]s pay[ée]s/i.test(x.label));
    const shortcuts = h_flex().gap(6).flex_wrap().items_center()
      .child(div().text_size(10.5).font_semibold().text_color(t.dim).child(tr("editor.shortcuts")))
      .when(Boolean(d.defaultTask), (el) => el.child(button(t, "sc-day", tr("editor.fullDay"),
        fill([{ taskId: d.defaultTask.taskId, qty: 1, comment: this.proposal(day, d.defaultTask.taskId)?.text ?? "" }]), { h: 24 }).tooltip(tr("editor.dayOn", { task: d.defaultTask.label }))))
      .when(Boolean(prevDay), (el) => el.child(button(t, "sc-copy", tr("editor.copy", { day: dayName(prevDay) }), fill((d.entries[prevDay] ?? []).map((e) => ({ taskId: e.taskId, qty: e.qty, comment: "" }))), { h: 24 })))
      .when(Boolean(leaveTask), (el) => el.child(button(t, "sc-leave", tr("editor.leave"), fill([{ taskId: leaveTask.taskId, qty: 1, comment: "" }]), { h: 24 })));
    const body = v_flex().id("ed-body").absolute().inset_0().gap(8).pb(8).overflow_y_scroll()
      .when(locked, (el) => el.children(values.length ? values.map(readCard) : [div().text_size(12).text_color(t.dim).child(tr("editor.nothingThatDay"))]))
      .when(!locked, (el) => el
        .children(rows.map((r, k) => this.projectCard(t, d, day, rows, r, k)))
        .when(rows.length === 0, (el) => el.child(div().text_size(12.5).text_color(t.muted).child(open ? tr("editor.empty") : tr("editor.holiday"))))
        .child(div().id("add-row").h(30).px(14).self_start().flex().items_center().rounded(8).border_1().border_dashed().border_color(tint(t.foreground, "33")).text_size(12.5).font_semibold().text_color(t.dim)
          .cursor_pointer().hover((s) => s.text_color(t.foreground)).on_click((_e, cx) => this.addRow(cx))
          .child(h_flex().gap(6).items_center().child(icon("plus", 13, t.dim)).child(tr("editor.addProject"))))
        .child(shortcuts));

    let note = "", noteColor = t.dim;
    if (dirty && !busy && st !== "saved") { note = tr("editor.modifiedKey", { key: window()?.platform === "macos" ? "⌘" : "Ctrl" }); noteColor = t.ansi3; }
    if (errorOf(st) !== undefined || st === "unchanged") { note = statusText(st); noteColor = errorOf(st) !== undefined ? warn : t.dim; }
    if (values.some((r) => !r.taskId)) note = tr("editor.pickEach");
    if (total > 1.0001) { note = tr("editor.overDay"); noteColor = warn; }
    const clearing = !locked && values.length === 0 && this.saved(day).length > 0;
    const action = clearing
      ? button(t, "clear", this.confirmClear ? tr("editor.confirmDelete") : tr("editor.deleteAll"),
        (_e, cx) => { if (this.confirmClear) this.save(cx); else { this.confirmClear = true; cx.notify(); } }, { variant: this.confirmClear ? "danger" : "quiet-danger", off: busy })
      : button(t, "save", busy ? tr("status.saving") : tr("editor.save"), (_e, cx) => this.save(cx), { variant: "solid", off: busy || !dirty || !valid });
    // ⌘ / Ctrl Entrée does exactly what the visible button allows, confirmation step included.
    this.submit = locked || busy ? null
      : clearing ? (cx) => { if (this.confirmClear) this.save(cx); else { this.confirmClear = true; cx.notify(); } }
      : dirty && valid ? (cx) => this.save(cx) : null;
    const foot = h_flex().gap(8).items_center().px(16).py(12).border_t(1).border_color(tint(t.foreground, "14"))
      .child(div().flex_1().min_w(0).whitespace_normal().text_size(11.5).text_color(note ? noteColor : leftColor).child(note || left))
      .when(!locked && !clearing && values.length > 0, (el) => el.child(button(t, "clear-all", tr("editor.deleteAll"), fill([]), { variant: "quiet-danger", off: busy })))
      .when(!locked && dirty, (el) => el.child(button(t, "reset", tr("editor.cancel"), fill(this.saved(day)))))
      .when(!locked, (el) => el.child(action));

    return v_flex().id("timesheet-editor").size_full().min_h(0).gap(12).text_size(13).text_color(t.foreground)
      .track_focus(this.focus).on_key_down((e, cx) => {
        if (e.key === "escape") { if (this.openDrop) { this.openDrop = null; cx.notify(); } else this.closeModal(); cx.stop_propagation(); }
        else if (e.key === "enter" && (window()?.platform === "macos" ? e.modifiers.platform : e.modifiers.control)) { this.submit?.(cx); cx.stop_propagation(); }
        else if (e.modifiers.alt && (e.key === "left" || e.key === "right")) { this.move(e.key === "left" ? -1 : 1, cx); cx.stop_propagation(); }
      })
      .child(top.px(16).pt(14))
      .child(div().flex_1().min_h(0).mx(16).relative().child(body).child(Scrollbar.vertical("ed-body").absolute().inset_0()))
      .child(foot);
  },
};
