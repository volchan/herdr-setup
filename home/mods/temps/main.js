// Temps panel: the last weeks of the Atiméüs timesheet (one row per week, one square per weekday), the day editor
// (editor.js) and the settings (settings.js). temps.py runs on the devpod and caches its reads in atimeus.json there.
import { View, div } from "gpui-kit";
import { v_flex, h_flex, Popup } from "gpui-base";
import { theme, props, shared, setShared, openOverlay, readTextFile, appHome, notify } from "herdr";
import {
  MONTHS, LOCK, STYLES, TODAY, CONFIG, setConfigLocal, loadConfig, hhmm, evening, today, isoWeek, dayName, fmt, islandFill,
  runPy, readCache, dropStatus, setStatus, gatherCommits, unlinked, todoDays, dayKind, dayLabel, LONG_MONTH, shiftMonth, isoLocal, machineOf, offline,
} from "./data.js";
import { icon, spinner, button, iconButton, dropdown, menuList, legendCard } from "./ui.js";
import { EDITOR } from "./editor.js";
import { SETTINGS } from "./settings.js";

export default class Temps extends View {
  init(_props, cx) {
    cx.spawn(async (cx) => { await loadConfig(); cx.notify(); });
    if (props()?.popup === "day") return this.initEditor(cx);
    if (props()?.popup === "settings") return this.initSettings(cx);
    this.data = null; this.month = null; // null: this month, which shifts on the 1st
    setShared("temps.loading", false); // a reload drops a refresh or a save in flight
    dropStatus("Enregistrement…");
    this.seen = shared("temps.refresh");
    this.handled = shared("temps.request")?.id ?? null;
    cx.timer.every(1000, (cx) => this.poll(cx));
    cx.timer.every(60000, (cx) => this.read(cx));
    cx.timer.every(10000, (cx) => { if (this.waiting && !this.loading) this.read(cx); });
    this.read(cx);
  }

  // Signals from the dialogs (config change, refresh asked, save asked), picked up outside render.
  poll(cx) {
    const sc = shared("temps.config");
    if (sc?.n && sc.n !== this.configSeen) { this.configSeen = sc.n; const { n: _n, ...c } = sc; setConfigLocal(c); cx.notify(); }
    const signal = shared("temps.refresh");
    if (signal && signal !== this.seen) { this.seen = signal; this.refresh(cx); }
    const req = shared("temps.request");
    if (req && req.id !== this.handled) { this.handled = req.id; this.runSave(req, cx); }
  }

  viewed() { return this.month ?? today().slice(0, 7); }

  setMonth(month, cx) {
    this.month = month === today().slice(0, 7) ? null : month;
    this.data = null; this.error = null; this.tried = null;
    this.read(cx);
    cx.notify();
  }

  // The shown month's cache every minute; Atiméüs itself when there is none, when this month's is from another day,
  // or older than today's update time (one try each: a failing Atiméüs isn't called every minute).
  read(cx) {
    cx.spawn(async (cx) => {
      await loadConfig();
      const month = this.viewed(), current = !this.month;
      try {
        const d = await readCache(month);
        if (d?.month === this.viewed() && !d.error && d.at !== this.data?.at) { this.data = d; setShared("temps.data", d); }
      } catch {}
      if (month !== this.viewed()) return;
      const stale = !this.data?.entries || (current && this.data.today !== today()), late = !stale && current && this.data.at < evening();
      const key = `${month}|${today()}|${evening()}`;
      if ((stale || late) && this.tried !== key) { this.tried = key; this.refresh(cx, late); }
      cx.notify();
    });
  }

  refresh(cx, remind = false) {
    if (this.loading) { this.again = true; return; }
    this.loading = true; setShared("temps.loading", true); cx.notify();
    cx.spawn(async (cx) => {
      const month = this.viewed(), first = new Date(`${month}-01T12:00:00`);
      first.setDate(first.getDate() - 7);
      const commits = await gatherCommits(this.data?.month === month ? this.data.days[0] : isoLocal(first)).catch(() => ({}));
      const r = await runPy(["state", JSON.stringify({ commits, month })]);
      this.waiting = null;
      if (month !== this.viewed()) r.error = null; // another month was picked meanwhile: its own read follows
      else if (r.error && offline(r.error)) { this.error = null; this.waiting = `Connexion à ${machineOf() ?? "la machine"}…`; this.tried = null; } // retried every 10 s
      else if (r.error) this.error = r.error;
      else {
        this.data = r; this.error = null; setShared("temps.data", r);
        dropStatus("Enregistré", "Rien à changer"); // fresh data now says what's saved
        const n = todoDays(r).length + (r.pastTodo?.length ?? 0);
        if (remind && CONFIG.remind !== false && n) notify({ title: "Temps à saisir", body: `${n} jour${n > 1 ? "s" : ""} à déclarer dans Atiméüs`, level: "warning", timeout: 15000 });
      }
      this.loading = false; setShared("temps.loading", false);
      cx.notify();
      if (this.again || month !== this.viewed()) { this.again = false; this.refresh(cx); }
    });
  }

  // Saves asked by the editor run here: closing the dialog would cancel its tasks.
  runSave(req, cx) {
    setStatus(req.day, "Enregistrement…");
    cx.spawn(async (cx) => {
      const r = await runPy(["save", req.day, JSON.stringify(req.rows)]);
      let text = "Enregistré";
      if (r.unchanged) text = "Rien à changer";
      if (r.error) text = `Erreur : ${r.error}`;
      setStatus(req.day, text);
      if (!r.unchanged) this.refresh(cx);
    });
  }

  openEditor(day, cx) {
    cx.spawn(async () => {
      let winH = 1410;
      try { winH = JSON.parse(await readTextFile(`${appHome()}/window.json`)).bounds[3]; } catch {}
      openOverlay({ mod: "temps", kind: "dialog", width: 680, height: Math.round(Math.min(0.85 * winH, 640)), props: { popup: "day", day, data: this.data, machine: machineOf() } });
    });
  }

  openSettings() {
    const n = (this.data?.tasks ?? []).filter((x) => x.kind === "project").length;
    openOverlay({ mod: "temps", kind: "dialog", width: 520, height: Math.min(720, 430 + n * 78), props: { popup: "settings", data: this.data, machine: machineOf() } });
  }

  // The one thing to do, by priority: a project without space, last month's missing days, late days, today, comments.
  todo(d, now, t) {
    const todo = todoDays(d, now), late = todo.filter((x) => x < now), orphans = unlinked(d);
    const noComment = d.days.filter((x) => x <= now && dayKind(d, x, now) === "uncommented" && !d.locked?.includes(x));
    const first = late[0] ?? todo[0] ?? noComment[0] ?? d.openDays.filter((x) => x <= now).pop() ?? now;
    const open = (cx) => this.openEditor(first, cx);
    if (orphans.length) return { color: t.blocked, alert: true, act: "Régler", go: () => this.openSettings(),
      title: orphans.length > 1 ? `${orphans.length} projets sans space` : "Projet sans space",
      sub: `Saisie automatique sans space lié : ${orphans.map((x) => x.label).join(", ")}` };
    if (!this.month && d.pastTodo?.length) {
      const prev = shiftMonth(this.viewed(), -1), n = d.pastTodo.length;
      return { color: t.blocked, act: "Voir", go: (cx) => this.setMonth(prev, cx), title: `${n} jour${n > 1 ? "s" : ""} à rattraper en ${LONG_MONTH(prev)}`,
        sub: d.pastTodo.map(dayName).join(", ") };
    }
    if (late.length) return { color: t.blocked, act: "Saisir", go: open, title: `${late.length} jour${late.length > 1 ? "s" : ""} à rattraper`,
      sub: late.map(dayName).join(", ") + (todo.includes(now) ? " · + aujourd'hui" : "") };
    if (todo.length) return { color: t.accent, act: "Saisir", go: open, title: "Aujourd'hui à saisir", sub: "Clique pour saisir la journée" };
    if (noComment.length) return { color: t.working, act: "Compléter", go: open,
      title: `${noComment.length} commentaire${noComment.length > 1 ? "s" : ""} à ajouter`, sub: noComment.map(dayName).join(", ") };
    const filled = d.openDays.filter((x) => (d.declared[x] ?? 0) >= 0.999).length;
    return { color: t.ansi2, go: open, title: "À jour", sub: `${filled}/${d.openDays.length} j déclarés sur ${d.days.length / 5} semaines` };
  }

  // Month + year picker: the year with its arrows, then its 12 months; months after this one can't be picked.
  monthPicker(t, month, now) {
    if (this.openDrop !== "month") this.pickYear = null; // reopened on the shown month's year
    const year = this.pickYear ?? Number(month.slice(0, 4)), thisMonth = now.slice(0, 7);
    const label = `${LONG_MONTH(month)} ${month.slice(0, 4)}`;
    const trigger = h_flex().id("month-pick").h(22).px(6).gap(4).items_center().rounded(6).cursor_pointer().hover((s) => s.bg(t.hover ?? t.surface))
      .child(div().text_size(11.5).font_semibold().text_color(month === thisMonth ? t.muted : t.accent).child(label))
      .child(icon("chevron-down", 11, t.dim));
    const cellFor = (m) => {
      const ym = `${year}-${String(m + 1).padStart(2, "0")}`, future = ym > thisMonth, picked = ym === month;
      return div().id(`m-${ym}`).h(28).flex().items_center().justify_center().rounded(6).text_size(12)
        .when(picked, (el) => el.bg(t.solid).text_color(t.solid_foreground).font_semibold())
        .when(!picked && ym === thisMonth, (el) => el.border_1().border_color(TODAY))
        .when(future, (el) => el.text_color(t.dim).opacity(0.4))
        .when(!future && !picked, (el) => el.cursor_pointer().hover((s) => s.bg(t.surface)))
        .when(!future, (el) => el.on_click((_e, cx) => { this.openDrop = null; this.pickYear = null; this.setMonth(ym, cx); }))
        .child(MONTHS[m]);
    };
    const list = menuList(t, 220).p(8).gap(6)
      .child(h_flex().items_center()
        .child(iconButton(t, "year-prev", "chevron-left", (_e, cx) => { this.pickYear = year - 1; cx.notify(); }, { size: 24, iconSize: 13 }))
        .child(div().flex_1().text_center().text_size(13).font_semibold().child(String(year)))
        .child(iconButton(t, "year-next", "chevron-right", (_e, cx) => { this.pickYear = year + 1; cx.notify(); }, { size: 24, iconSize: 13, off: year >= Number(now.slice(0, 4)) })))
      .children([0, 3, 6, 9].map((r) => h_flex().gap(4).children([r, r + 1, r + 2].map((m) => cellFor(m).flex_1()))));
    return dropdown(this, "month", trigger, list);
  }

  render(cx) {
    if (props()?.popup === "day") return this.renderEditor(cx);
    if (props()?.popup === "settings") return this.renderSettings();
    const t = theme(), d = this.data, now = today(), styles = STYLES(t);
    const hm = (ms) => { const x = new Date(ms); return `${x.getHours()}h${String(x.getMinutes()).padStart(2, "0")}`; };
    const month = this.viewed();
    const monthLabel = LONG_MONTH(month) + (month.slice(0, 4) === now.slice(0, 4) ? "" : ` ${month.slice(0, 4)}`);
    const header = h_flex().h(34).flex_none().pl(16).pr(10).gap(6).items_center()
      .child(div().text_size(13).font_bold().text_color(t.foreground).child("Temps"))
      .child(this.monthPicker(t, month, now))
      .child(div().flex_1())
      .when(Boolean(d?.at) && !this.loading, (el) => el.child(div().text_size(10.5).text_color(t.dim)
        .tooltip(`Dernière lecture d'Atiméüs · mise à jour auto à ${hhmm(CONFIG.refresh)}`).child(hm(d.at))))
      .child(this.loading ? spinner(12, t.working)
        : div().id("temps-reload").size(22).flex().items_center().justify_center().rounded(6).cursor_pointer()
          .hover((s) => s.bg(t.hover ?? t.surface)).tooltip("Actualiser").on_click((_e, cx) => this.refresh(cx)).child(icon("refresh", 12, t.dim)));
    const card = (...body) => v_flex().size_full().min_h(0).rounded(13).overflow_hidden().bg(islandFill(t.chrome)).border_1().border_color(t.border)
      .text_color(t.foreground).text_size(13).child(header).children(body);
    if (!d?.entries) return card(div().px(16).py(10).text_size(12).text_color(this.error ? t.blocked : t.dim).child(this.error ?? this.waiting ?? "Lecture d'Atiméüs…"));

    const locked = new Set(d.locked ?? []), late = new Set(todoDays(d, now).filter((x) => x < now));
    const cell = (x) => {
      const kind = dayKind(d, x, now), s = styles[kind], n = d.entries?.[x]?.length ?? 0;
      let tip = `${dayName(x)} · ${dayLabel(d, x, kind)}`;
      if (locked.has(x)) tip += ` · ${LOCK[d.status?.[x.slice(0, 7)]] ?? "mois verrouillé"}`;
      if (n > 1) tip += ` · ${n} projets`;
      return div().id(`temps-day-${x}`).w(30).h(24).flex_none().flex().items_center().justify_center().rounded(6)
        .bg(s.bg).border_1().border_color(x === now ? TODAY : s.line).text_size(11).font_semibold().text_color(s.fg)
        .when(locked.has(x) || x.slice(0, 7) !== month, (el) => el.opacity(x.slice(0, 7) !== month ? 0.4 : 0.6))
        .when(kind !== "holiday" || n > 0, (el) => el.cursor_pointer().hover((st) => st.border_color(t.foreground)).on_click((_e, cx) => this.openEditor(x, cx)))
        .tooltip(tip).child(String(Number(x.slice(8))));
    };
    const weekRow = (w) => {
      const open = w.filter((x) => d.openDays.includes(x)), done = open.reduce((s, x) => s + Math.min(1, d.declared[x] ?? 0), 0);
      const full = open.length > 0 && done >= open.length - 0.001, start = new Date(w[0] + "T12:00:00");
      return h_flex().gap(5).items_center()
        .child(v_flex().w(58).flex_none()
          .child(div().text_size(11.5).font_semibold().text_color(w.includes(now) ? t.foreground : t.muted).child(`S${isoWeek(w[0])}`))
          .child(div().text_size(9.5).text_color(t.dim).child(`${start.getDate()} ${MONTHS[start.getMonth()]}`)))
        .child(div().flex_1())
        .children(w.map(cell))
        .child(div().flex_1())
        .child(h_flex().w(58).flex_none().justify_end().text_size(11).font_semibold().text_color(w.some((x) => late.has(x)) ? t.blocked : t.dim)
          .child(full ? icon("check", 13, t.ansi2) : `${fmt(done)}/${open.length}`));
    };
    const weeks = [];
    for (let i = 0; i < d.days.length; i += 5) weeks.push(d.days.slice(i, i + 5));

    const h = this.todo(d, now, t);
    const hero = h_flex().mx(12).mt(4).px(12).py(8).gap(10).items_center().rounded(10).bg(h.color + "18").border_1().border_color(h.color + "45")
      .child(v_flex().flex_1().min_w(0)
        .child(h_flex().gap(6).items_center()
          .when(!h.act || h.alert, (el) => el.child(icon(h.alert ? "triangle-alert" : "check", 14, h.color)))
          .child(div().text_size(13).font_semibold().text_color(h.color).child(h.title)))
        .child(div().truncate().text_size(11).text_color(t.dim).child(h.sub)))
      .child(h.act ? button(t, "temps-act", h.act, (_e, cx) => h.go(cx), { variant: "solid", h: 26 })
        : div().id("temps-detail").text_size(11).text_color(t.dim).cursor_pointer().hover((s) => s.text_color(t.foreground)).on_click((_e, cx) => h.go(cx)).child("Ouvrir"));

    const lock = LOCK[d.status?.[month]]; // the shown month's own state only: a neighbour day's month says nothing here
    const grid = v_flex().px(14).pt(10).gap(4)
      .child(h_flex().gap(5).child(div().w(58).flex_none()).child(div().flex_1()).children(["lun", "mar", "mer", "jeu", "ven"].map((l) => div().w(30).flex_none().text_center().text_size(9.5).text_color(t.dim).child(l))).child(div().flex_1()).child(div().w(58).flex_none()))
      .children(weeks.map(weekRow));
    const small = (id) => div().id(id).size(18).flex().items_center().justify_center().rounded(5).hover((s) => s.bg(t.hover ?? t.surface));
    const foot = h_flex().px(16).pt(8).gap(6).items_center().text_size(10).text_color(t.dim)
      .child(h_flex().flex_1().min_w(0).gap(4).items_center().when(Boolean(lock), (el) => el.child(icon("lock", 10, t.dim)).child(div().min_w(0).truncate().child(lock))))
      .child(div().flex_none().child(`auto ${hhmm(CONFIG.refresh)}`))
      .child(Popup.new("temps-legend-pop", small("temps-legend").on_hover((on, cx) => { this.legend = on; cx.notify(); }).child(icon("info", 12, t.dim)))
        .anchor("bottom_right").when(Boolean(this.legend), (el) => el.content(legendCard(t))))
      .child(small("temps-settings-btn").cursor_pointer().tooltip("Réglages").on_click(() => this.openSettings()).child(icon("settings", 12, t.dim)));
    return card(hero, grid, foot, ...(this.waiting ? [div().px(16).pt(4).text_size(11).text_color(t.dim).truncate().child(this.waiting)] : []), ...(this.error ? [div().px(16).pt(4).text_size(11).text_color(t.blocked).truncate().child(this.error)] : []));
  }
}

Object.assign(Temps.prototype, EDITOR, SETTINGS);
