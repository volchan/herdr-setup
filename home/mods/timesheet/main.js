// Timesheet panel: the last weeks of the Atiméüs timesheet (one row per week, one square per weekday), the day editor
// (editor.js) and the settings (settings.js). temps.py runs here and caches its reads in ~/.local/state/herdr/atimeus-<month>.json.
import { View, div } from "gpui-kit";
import { v_flex, h_flex, Popup } from "gpui-base";
import { theme, props, shared, setShared, readTextFile, appHome, notify, run, checking, layout, nextCommand } from "herdr";
import { dragPress, dragOver } from "./drag.js";
import {
  MONTHS, lockOf, STYLES, TODAY, CONFIG, setConfigLocal, loadConfig, hhmm, evening, today, isoWeek, dayName, fmt, islandFill,
  runPy, readCache, dropStatus, setStatus, gatherCommits, placesOf, unlinked, todoDays, dayKind, dayLabel, LONG_MONTH, shiftMonth, isoLocal,
  linkOf, modeOf, expired, signIn, pickAccount, sawAtimeus, tint,
} from "./data.js";
import { maxDialogH, openDialog, closeDialog, markDialog, unmarkDialog } from "./dialog.js";
import { t as tr, loadStrings } from "./i18n.js";
import { icon, stateIcon, button, iconButton, dropdown, menuList, legendCard } from "./ui.js";
import { EDITOR } from "./editor.js";
import { SETTINGS } from "./settings.js";

/** @typedef {import("gpui-kit").Context} Context */
/** @typedef {import("gpui-kit").AsyncContext} AsyncContext */
/** @typedef {import("gpui-kit").Element} Element */
/** @typedef {import("gpui-kit").Task} Task */
/** @typedef {import("./data.js").Theme} Theme */
/** @typedef {import("./data.js").Color} Color */
/** @typedef {import("./data.js").TimesheetData} TimesheetData */
/** @typedef {import("./data.js").Config} Config */
/** A layout node (layout()): a block, row or column. @typedef {{ id?: string, size?: { px?: number }, children?: LayoutNode[] }} LayoutNode */
/** A save asked by the editor (shared "timesheet.request"). @typedef {{ id: number, kind: "save", day: string, rows: import("./data.js").Row[] }} SaveRequest */
/** What slideBlock keeps on its owner. @typedef {{ slideTask?: Task | null, slid?: boolean }} SlideOwner */
/** The panel's call to action. @typedef {{ color: Color, alert?: boolean, act?: string, go: (cx: Context) => void, title: string, sub: string }} Todo */
/** The editor and settings methods and fields, mixed into the prototype at the end of the file.
 * @typedef {typeof EDITOR & import("./editor.js").EditorState & typeof SETTINGS & import("./settings.js").SettingsState & import("./ui.js").DropView & SlideOwner} Mixins */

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
/** @param {SlideOwner} owner @param {Context} cx @param {string} id @param {number} to px @param {() => void} [done] @returns {void} */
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

// The base's type carries the mixed-in methods; at run time it is View itself.
const MixedView = /** @type {abstract new (props?: import("gpui-shell").Props) => View & Mixins} */ (View);

export default class Timesheet extends MixedView {
  /** @param {import("gpui-shell").Props} _props @param {AsyncContext} cx @returns {void} */
  init(_props, cx) {
    if (props()?.popup) markDialog();
    if (!checking()) cx.spawn(async (cx) => { await loadStrings(); cx.notify(); });
    cx.spawn(async (cx) => { await loadConfig(); cx.notify(); });
    if (props()?.popup === "day") return this.initEditor(cx);
    if (props()?.popup === "settings") return this.initSettings(cx);
    /** @type {TimesheetData | null} */
    this.data = null;
    /** @type {string | null} */
    this.month = null; // null: this month, which shifts on the 1st
    if (shared("timesheet.loading")) setShared("timesheet.loading", false); // a reload drops a refresh or a save in flight
    dropStatus("saving");
    /** @type {unknown} */
    this.seen = shared("timesheet.refresh");
    /** @type {number | undefined} */
    this.configSeen = /** @type {{ n?: number } | null} */ (shared("timesheet.config"))?.n; // the persisted copy is older than config.json
    /** @type {number | null} */
    this.handled = /** @type {SaveRequest | null} */ (shared("timesheet.request"))?.id ?? null;
    cx.timer.every(1000, (cx) => this.poll(cx));
    // timesheet.settings (Volchan's Herd's Mod settings) opens the settings, as the gear does.
    if (!checking()) cx.spawn(async () => { for (;;) if (await nextCommand() === "settings") this.openSettings(); });
    cx.timer.every(60000, (cx) => this.read(cx));
    this.read(cx);
  }

  // Signals from the dialogs (config change, refresh asked, save asked), picked up outside render.
  /** @param {AsyncContext} cx @returns {void} */
  poll(cx) {
    const sc = /** @type {(Config & { n: number }) | null} */ (shared("timesheet.config"));
    if (sc?.n && sc.n !== this.configSeen) { this.configSeen = sc.n; const { n: _n, ...c } = sc; setConfigLocal(c); cx.notify(); }
    const signal = shared("timesheet.refresh");
    if (signal && signal !== this.seen) { this.seen = signal; this.refresh(cx); }
    const req = /** @type {SaveRequest | null} */ (shared("timesheet.request"));
    if (req && req.id !== this.handled) { this.handled = req.id; this.runSave(req, cx); }
    this.publishSummary();
  }

  // Volchan's Herd's Mod settings line: the update time, and the projects left without a space.
  /** @returns {void} */
  publishSummary() {
    const n = this.data ? unlinked(this.data).length : 0;
    const text = [tr("summary.update", { time: hhmm(CONFIG.refresh) }), n ? tr("summary.orphans", { n }) : null].filter(Boolean).join(" · ");
    const was = /** @type {{ text: string, todo: boolean } | null} */ (shared("timesheet.summary"));
    if (text && (was?.text !== text || was?.todo !== n > 0)) setShared("timesheet.summary", { text, todo: n > 0 });
  }

  /** @returns {string} the shown month, "YYYY-MM" */
  viewed() { return this.month ?? today().slice(0, 7); }

  /** @param {string} month @param {Context} cx @returns {void} */
  setMonth(month, cx) {
    this.month = month === today().slice(0, 7) ? null : month;
    this.data = null;
    /** @type {string | null} */
    this.error = null;
    /** @type {string | null} */
    this.tried = null;
    this.read(cx);
    cx.notify();
  }

  // The shown month's cache every minute; Atiméüs itself when there is none, when this month's is from another day,
  // or older than today's update time (one try each: a failing Atiméüs isn't called every minute).
  /** @param {Context} cx @returns {void} */
  read(cx) {
    cx.spawn(async (cx) => {
      await loadConfig();
      const month = this.viewed(), current = !this.month;
      // The cache changes when a refresh runs: read it every 10 minutes; the checks below run each minute.
      if (this.data?.month !== month || Date.now() - (this.readAt ?? 0) > 600000) {
        try {
          const d = await readCache(month);
          /** @type {number} */
          this.readAt = Date.now();
          if (d?.month === this.viewed() && !d.error && d.at !== this.data?.at) { this.data = d; setShared("timesheet.data", d); }
        } catch {}
      }
      if (month !== this.viewed()) return;
      const stale = !this.data?.entries || (current && this.data.today !== today()), late = !stale && current && this.data.at < evening();
      const key = `${month}|${today()}|${evening()}`;
      if ((stale || late) && this.tried !== key) { this.tried = key; this.refresh(cx, late); }
      cx.notify();
    });
  }

  /** @param {Context} cx @param {boolean} [remind] notify of the days left to fill @returns {void} */
  refresh(cx, remind = false) {
    if (this.loading) {
      /** @type {boolean} */
      this.again = true;
      return;
    }
    this.setLoading(true); cx.notify();
    cx.spawn(async (cx) => {
      const month = this.viewed(), first = new Date(`${month}-01T12:00:00`);
      first.setDate(first.getDate() - 7);
      await pickAccount().catch(() => {});
      const commits = await gatherCommits(this.data?.month === month ? this.data.days[0] : isoLocal(first)).catch(() => ({}));
      const r = /** @type {TimesheetData} */ (await runPy(["state", JSON.stringify({ commits, month, places: placesOf() })]));
      if (month !== this.viewed()) r.error = null; // another month was picked meanwhile: its own read follows
      else if (r.error) this.error = r.error;
      else {
        this.data = r; this.error = null; setShared("timesheet.data", r); sawAtimeus();
        dropStatus("saved", "unchanged"); // fresh data now says what's saved
        const n = todoDays(r).length + (r.pastTodo?.length ?? 0);
        if (remind && CONFIG.remind !== false && n) notify({ title: tr("notify.title"), body: tr("notify.body", { n }), level: "warning", timeout: 15000 });
      }
      this.setLoading(false);
      cx.notify();
      if (this.again || month !== this.viewed()) { this.again = false; this.refresh(cx); }
    });
  }

  // Only the day dialog reads it: no shared write (which re-renders every mod) while it is closed.
  /** @param {boolean} on @returns {void} */
  setLoading(on) {
    /** @type {boolean} */
    this.loading = on;
    const want = on && /** @type {{ mod?: string } | null} */ (shared("ui.modal"))?.mod === "timesheet";
    if (Boolean(shared("timesheet.loading")) !== want) setShared("timesheet.loading", want);
  }

  // Saves asked by the editor run here: closing the dialog would cancel its tasks.
  /** @param {SaveRequest} req @param {Context} cx @returns {void} */
  runSave(req, cx) {
    setStatus(req.day, "saving");
    cx.spawn(async (cx) => {
      const r = await runPy(["save", req.day, JSON.stringify(req.rows)]);
      /** @type {import("./data.js").SaveStatus} */
      let st = "saved";
      if (r.unchanged) st = "unchanged";
      if (r.error) st = { error: r.error };
      setStatus(req.day, st);
      if (!r.unchanged) this.refresh(cx);
    });
  }

  /** @param {string} day @param {Context} cx @returns {void} */
  openEditor(day, cx) {
    cx.spawn(async () => {
      let winH = 1410;
      try { winH = JSON.parse(await readTextFile(`${appHome()}/window.json`)).bounds[3]; } catch {}
      openDialog(680, Math.round(Math.min(0.85 * winH, 640)), { popup: "day", day, data: this.data });
    });
  }

  // The window fits its content: header, agent, schedule, footer ~565, a project card ~88, its "no space" card ~95 more (its text wraps to two lines).
  /** @returns {void} */
  openSettings() {
    const projects = (this.data?.tasks ?? []).filter((x) => x.kind === "project");
    const h = projects.reduce((sum, p) => sum + 88 + (modeOf(p.taskId) === "auto" && !linkOf(p.taskId) ? 95 : 0), 565);
    openDialog(640, Math.min(maxDialogH(), h), { popup: "settings", data: this.data });
  }

  // The one thing to do, by priority: a project without space, last month's missing days, late days, today, comments.
  /** @param {TimesheetData} d @param {string} now @param {Theme} t @returns {Todo} */
  todo(d, now, t) {
    const todo = todoDays(d, now), late = todo.filter((x) => x < now), orphans = unlinked(d);
    const noComment = d.days.filter((x) => x <= now && dayKind(d, x, now) === "uncommented" && !d.locked?.includes(x));
    const first = late[0] ?? todo[0] ?? noComment[0] ?? d.openDays.filter((x) => x <= now).pop() ?? now;
    /** @param {Context} cx */
    const open = (cx) => this.openEditor(first, cx);
    if (orphans.length) return { color: t.blocked, alert: true, act: tr("todo.settle"), go: () => this.openSettings(),
      title: tr("todo.orphans", { n: orphans.length }),
      sub: tr("todo.orphansSub", { projects: orphans.map((x) => x.label).join(", ") }) };
    if (!this.month && d.pastTodo?.length) {
      const prev = shiftMonth(this.viewed(), -1), n = d.pastTodo.length;
      return { color: t.blocked, act: tr("todo.see"), go: (cx) => this.setMonth(prev, cx), title: tr("todo.pastMonth", { n, month: LONG_MONTH(prev) }),
        sub: d.pastTodo.map(dayName).join(", ") };
    }
    if (late.length) return { color: t.blocked, act: tr("todo.enter"), go: open, title: tr("todo.late", { n: late.length }),
      sub: late.map(dayName).join(", ") + (todo.includes(now) ? tr("todo.plusToday") : "") };
    if (todo.length) return { color: t.accent, act: tr("todo.enter"), go: open, title: tr("todo.today"), sub: tr("todo.todaySub") };
    if (noComment.length) return { color: t.working, act: tr("todo.complete"), go: open,
      title: tr("todo.comments", { n: noComment.length }), sub: noComment.map(dayName).join(", ") };
    const filled = d.openDays.filter((x) => (d.declared[x] ?? 0) >= 0.999).length;
    return { color: t.ansi2, go: open, title: tr("todo.upToDate"), sub: tr("todo.upToDateSub", { filled, total: d.openDays.length, weeks: d.days.length / 5 }) };
  }

  // Month + year picker: the year with its arrows, then its 12 months; months after this one can't be picked.
  /** @param {Theme} t @param {string} month @param {string} now @returns {Element} */
  monthPicker(t, month, now) {
    if (this.openDrop !== "month") {
      /** @type {number | null} */
      this.pickYear = null; // reopened on the shown month's year
    }
    const year = this.pickYear ?? Number(month.slice(0, 4)), thisMonth = now.slice(0, 7);
    const label = `${LONG_MONTH(month)} ${month.slice(0, 4)}`;
    const trigger = h_flex().id("month-pick").h(22).px(6).gap(4).items_center().rounded(6).cursor_pointer().hover((s) => s.bg(t.hover ?? t.surface))
      .child(div().text_size(11.5).font_semibold().text_color(month === thisMonth ? t.muted : t.accent).child(label))
      .child(icon("chevron-down", 11, t.dim));
    /** @param {number} m @returns {Element} */
    const cellFor = (m) => {
      const ym = `${year}-${String(m + 1).padStart(2, "0")}`, future = ym > thisMonth, picked = ym === month;
      return div().id(`m-${ym}`).h(28).flex().items_center().justify_center().rounded(6).text_size(12)
        .when(picked, (el) => el.bg(t.solid).text_color(t.solid_foreground).font_semibold())
        .when(!picked && ym === thisMonth, (el) => el.border_1().border_color(TODAY))
        .when(future, (el) => el.text_color(t.dim).opacity(0.4))
        .when(!future && !picked, (el) => el.cursor_pointer().hover((s) => s.bg(t.surface)))
        .when(!future, (el) => el.on_click((_e, cx) => { this.openDrop = null; this.pickYear = null; this.setMonth(ym, cx); }))
        .child(MONTHS()[m]);
    };
    const list = menuList(t, 220).p(8).gap(6)
      .child(h_flex().items_center()
        .child(iconButton(t, "year-prev", "chevron-left", (_e, cx) => { this.pickYear = year - 1; cx.notify(); }, { size: 24, iconSize: 13 }))
        .child(div().flex_1().text_center().text_size(13).font_semibold().child(String(year)))
        .child(iconButton(t, "year-next", "chevron-right", (_e, cx) => { this.pickYear = year + 1; cx.notify(); }, { size: 24, iconSize: 13, off: year >= Number(now.slice(0, 4)) })))
      .children([0, 3, 6, 9].map((r) => h_flex().gap(4).children([r, r + 1, r + 2].map((m) => cellFor(m).flex_1()))));
    return dropdown(this, "month", trigger, list);
  }

  /** @returns {void} */
  closeModal() { closeDialog(); }

  /** @returns {void} */
  close() { unmarkDialog(); }

  /** @param {Element} el @returns {Element} */
  modal(el) {
    const t = /** @type {Theme} */ (theme());
    return el.bg(t.popover ?? t.surface);
  }

  /** @param {Context} cx @returns {Element} */
  render(cx) {
    if (props()?.popup === "day") return this.modal(this.renderEditor());
    if (props()?.popup === "settings") return this.modal(this.renderSettings());
    const t = /** @type {Theme} */ (theme()), d = this.data, now = today(), styles = STYLES(t);
    /** @param {number} ms @returns {string} */
    const hm = (ms) => { const x = new Date(ms); return hhmm(`${x.getHours()}:${String(x.getMinutes()).padStart(2, "0")}`); };
    const month = this.viewed();
    const lock = lockOf(d?.status?.[month]); // the shown month's own state only: a neighbour day's month says nothing here
    /** @param {string} id @returns {Element} */
    const small = (id) => div().id(id).size(22).flex().items_center().justify_center().rounded(6).hover((s) => s.bg(t.hover ?? t.surface));
    const header = h_flex().h(34).flex_none().pl(12).pr(8).gap(4).items_center().cursor_grab().on_mouse_down("left", (e) => dragPress("timesheet", tr("panel.title"), e))
      .child(div().text_size(13).font_bold().text_color(t.foreground).child(tr("panel.title")))
      .child(this.monthPicker(t, month, now))
      .when(Boolean(lock), (el) => el.child(div().id("timesheet-lock").tooltip(lock).child(icon("lock", 11, t.dim))))
      .child(div().flex_1())
      .when(Boolean(d?.at) && !this.loading, (el) => el.child(div().font_family("JetBrainsMono Nerd Font").text_size(12).text_color(t.foreground)
        .tooltip(tr("panel.lastRead", { time: hhmm(CONFIG.refresh) })).child(hm(d.at))))
      .child(this.loading ? stateIcon(t, "refreshing")
        : div().id("timesheet-reload").size(22).flex().items_center().justify_center().rounded(6).cursor_pointer()
          .hover((s) => s.bg(t.hover ?? t.surface)).tooltip(tr("panel.refresh")).on_click((_e, cx) => this.refresh(cx)).child(stateIcon(t, "refresh")))
      .child(Popup.new("timesheet-legend-pop", small("timesheet-legend").on_hover((on, cx) => { this.legend = on; cx.notify(); }).child(icon("info", 12, t.dim)))
        .anchor("top_right").when(Boolean(this.legend), (el) => el.content(div().id("timesheet-legend-card").mt(6)
          .on_hover((on, cx) => { if (!on) { this.legend = false; cx.notify(); } }).child(legendCard(t)))))
      .child(small("timesheet-settings-btn").cursor_pointer().tooltip(tr("panel.settings")).on_click(() => this.openSettings()).child(icon("settings", 13, t.dim)));
    // The island takes the height of what it shows (5 or 6 weeks, an error line).
    /** @param {number} h @param {Context} cx */
    const fit = (h, cx) => {
      const px = Math.ceil(h) + 2;
      if (checking() || px === this.fittedPx) return;
      /** @type {number} */
      this.fittedPx = px;
      slideBlock(this, cx, "timesheet", px);
    };
    /** @param {...Element} body @returns {Element} */
    const card = (...body) => v_flex().on_mouse_move((e) => dragOver("timesheet", e)).size_full().min_h(0).rounded(13).overflow_hidden().bg(islandFill(t.chrome)).border_1().border_color(t.border)
      .text_color(t.foreground).text_size(13)
      .child(v_flex().id("timesheet-content").flex_none().pb(12).on_size_change((size, cx) => fit(size.height, cx)).child(header).children(body));
    // An expired Claude login comes with its way out: a terminal that signs the account in again.
    /** @param {number} pt @returns {Element} */
    const errorLine = (pt) => h_flex().px(16).pt(pt).gap(8).items_center()
      .child(div().id("timesheet-error").flex_1().min_w(0).truncate().text_size(11).text_color(t.blocked).tooltip(this.error).child(this.error))
      .when(expired(this.error), (el) => el.child(div().id("timesheet-signin").flex_none().px(8).rounded_full().bg(tint(t.blocked, "26")).text_size(11)
        .text_color(t.blocked).cursor_pointer().hover((s) => s.opacity(0.85)).on_click(() => signIn(CONFIG.agent?.configDir ?? "")).child(tr("panel.signIn"))));
    if (!d?.entries) return card(this.error ? errorLine(10) : div().px(16).py(10).text_size(12).text_color(t.dim).child(tr("panel.reading")));

    const locked = new Set(d.locked ?? []), late = new Set(todoDays(d, now).filter((x) => x < now));
    /** @param {string} x @returns {Element} */
    const cell = (x) => {
      const kind = dayKind(d, x, now), s = styles[kind], n = d.entries?.[x]?.length ?? 0;
      let tip = `${dayName(x)} · ${dayLabel(d, x, kind)}`;
      if (locked.has(x)) tip += ` · ${lockOf(d.status?.[x.slice(0, 7)]) ?? tr("lock.default")}`;
      if (n > 1) tip += ` · ${tr("panel.projects", { n })}`;
      return div().id(`timesheet-day-${x}`).flex_1().h(22).font_family("JetBrainsMono Nerd Font").flex().items_center().justify_center().rounded(6)
        .bg(s.bg).border_1().border_color(x === now ? TODAY : s.line).text_size(11).font_semibold().text_color(s.fg)
        .when(locked.has(x) || x.slice(0, 7) !== month, (el) => el.opacity(x.slice(0, 7) !== month ? 0.4 : 0.6))
        .when(kind !== "holiday" || n > 0, (el) => el.cursor_pointer().hover((st) => st.border_color(t.foreground)).on_click((_e, cx) => this.openEditor(x, cx)))
        .tooltip(tip).child(String(Number(x.slice(8))));
    };
    /** @param {string[]} w @returns {Element} */
    const weekRow = (w) => {
      const open = w.filter((x) => d.openDays.includes(x)), done = open.reduce((s, x) => s + Math.min(1, d.declared[x] ?? 0), 0);
      const full = open.length > 0 && done >= open.length - 0.001, start = new Date(w[0] + "T12:00:00");
      return h_flex().id(`timesheet-week-${w[0]}`).gap(5).items_center()
        .child(div().id(`timesheet-wk-${w[0]}`).w(30).flex_none().font_family("JetBrainsMono Nerd Font").text_size(10.5).text_color(w.includes(now) ? t.foreground : t.dim)
          .tooltip(tr("date.weekOf", { day: start.getDate(), month: MONTHS()[start.getMonth()] })).child(tr("date.week", { n: isoWeek(w[0]) })))
        .children(w.map(cell))
        .child(h_flex().w(26).flex_none().justify_end().text_size(11).text_color(w.some((x) => late.has(x)) ? t.blocked : t.dim)
          .child(full ? icon("check", 12, t.ansi2) : `${fmt(done)}/${open.length}`));
    };
    /** @type {string[][]} */
    const weeks = [];
    for (let i = 0; i < d.days.length; i += 5) weeks.push(d.days.slice(i, i + 5));

    const h = this.todo(d, now, t);
    const hero = h_flex().id("timesheet-hero").mx(12).px(10).py(6).gap(8).items_center().rounded(8).bg(tint(h.color, "14"))
      .cursor_pointer().on_click((_e, cx) => h.go(cx)).tooltip(h.sub)
      .when(Boolean(h.alert), (el) => el.child(icon("triangle-alert", 12, h.color)))
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(h.color).child(h.sub ? `${h.title} · ${h.sub}` : h.title))
      .when(Boolean(h.act), (el) => el.child(div().flex_none().px(8).rounded_full().bg(tint(h.color, "26")).text_size(11).text_color(h.color).child(h.act)));

    const grid = v_flex().px(12).pt(8).gap(4).children(weeks.map(weekRow));
    return card(hero, grid, ...(this.error ? [errorLine(4)] : []));
  }
}

Object.assign(Timesheet.prototype, EDITOR, SETTINGS);
