import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, HoverCard, Switch, InputState, Input } from "gpui-base";
import { settings, shared, setShared, nextCommand, theme, props, openOverlay, closeOverlay, checking, window } from "herdr";
import { dragPress, dragOver } from "./drag.js";
import { KINDS, TYPES, OUTLOOK_MISSING, platform, readConfig, writeConfig, firstConfig, readAll, testIcal, outlookInstalled, masked, httpUrl, openUrl, calendarApp, playAlert } from "./sources.js";
const GOOGLE_SETTINGS = "https://calendar.google.com/calendar/r/settings";
const GOOGLE_ICAL = /^https:\/\/calendar\.google\.com\/calendar\/ical\/[^/]+\/private-[^/]+\/basic\.ics$/;

// The islands' fill at the opacity set in islands-workspace-chrome/settings.json, like the islands mods.
const islandFill = (c) => {
  const o = shared("islands.opacity");
  if (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  return c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0");
};


// Today's events from the sources set up in the calendar setup (sources.js): the macOS Calendar,
// iCal addresses, Outlook on Windows. A click on an event opens its details.
const DAYS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const STATUS = { 2: ["check", "accepté"], 3: ["x", "refusé"], 4: ["circle-help", "peut-être"] };
const two = (v) => String(v).padStart(2, "0");
const hhmm = (d) => `${two(d.getHours())}:${two(d.getMinutes())}`;
const dayLabel = (d) => `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;

// A video-call link, wherever the invitation put it.
const MEETING = /https:\/\/(?:meet\.google\.com|(?:[\w-]+\.)*zoom\.us|teams\.microsoft\.com|(?:[\w-]+\.)*webex\.com)\/[^\s<>")]+/i;
const firstLink = (e) => MEETING.exec(`${e.url} ${e.location} ${e.notes}`)?.[0] ?? (/^https?:/.test(e.url) ? e.url : null);

const MIN = 60000, MONO = "JetBrainsMono Nerd Font";
const span = (ms) => {
  const m = Math.max(1, Math.round(ms / MIN));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${two(m % 60)}` : ""}`;
};
const timed = (events) => events.filter((e) => !e.allDay);
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const evKey = (e) => `${e.start}|${e.title}`;
const hours = (d) => d.getHours() + d.getMinutes() / 60;

// What the island says: the event under way (time left), else the next one today (time to it).
function focus(events, now) {
  const list = timed(events);
  const cur = list.find((e) => new Date(e.start) <= now && now < new Date(e.end));
  if (cur) return { e: cur, word: "reste", ms: new Date(cur.end) - now, live: true };
  const next = list.find((e) => new Date(e.start) > now);
  return next ? { e: next, word: "dans", ms: new Date(next.start) - now, live: false } : null;
}

// The frieze spans 8 h to 19 h, wider when an event starts earlier or ends later.
function range(events) {
  const list = timed(events);
  const from = Math.min(8, ...list.map((e) => Math.floor(hours(new Date(e.start)))));
  const to = Math.max(19, ...list.map((e) => { const d = new Date(e.end); return d.getDate() !== new Date(e.start).getDate() ? 24 : Math.ceil(hours(d)); }));
  return { from, to };
}

const FULL_DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const FULL_MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const nextLine = (e) => { const d = new Date(e.start); return `Prochain rendez-vous : ${fullDay(d)} à ${hhmm(d)}, ${e.title}`; };
const fullDay = (d) => `${FULL_DAYS[d.getDay()]} ${d.getDate()} ${FULL_MONTHS[d.getMonth()]}`;
// Where an event takes place when it's not a link.
const place = (e) => (/^https?:/.test(e.location ?? "") ? "" : (e.location ?? "").split("\n")[0].trim());
const ALERT_MS = 15000;

function alertText(kind, e, other, now) {
  const start = new Date(e.start), end = new Date(e.end), where = firstLink(e) ? " · visio" : place(e) ? ` · ${place(e)}` : "";
  if (kind === "overlap") {
    const ago = Math.floor((now - start) / MIN);
    return { title: `${other.title} déborde`, body: `Fin prévue à ${hhmm(new Date(other.end))}. ${e.title} ${ago > 0 ? `a commencé il y a ${ago} min` : "commence maintenant"}.` };
  }
  if (kind === "now") return { title: `${e.title} commence`, body: `${hhmm(start)} · ${span(end - start)}${where}` };
  return { title: `${e.title} dans ${kind === "1" ? "1 min" : span(start - now)}`, body: `${hhmm(start)} – ${hhmm(end)}${where}` };
}

// Sample days for the demo commands (no real data).
const at = (h, m) => { const d = new Date(); d.setHours(h, m, 0, 0); return d; };
const blank = { url: "", location: "", notes: "", calendar: "Démo" };
const ev = (title, h, m, mins, more) => ({ ...blank, title, start: at(h, m).toISOString(), end: new Date(at(h, m).getTime() + mins * MIN).toISOString(), allDay: false, ...more });
const allDay = (title) => ({ ...blank, title, start: at(0, 0).toISOString(), end: at(23, 59).toISOString(), allDay: true });
const VISIO = { url: "https://meet.google.com/abc-defg-hij" };
const day = (second = "Revue de sprint") => [ev("Point d'équipe", 10, 0, 30, VISIO), ev(second, 11, 30, 60, VISIO), ev("Atelier IA", 14, 0, 90, { location: "Salle de réunion" }), ev("Démo client", 17, 0, 45, VISIO)];
const sampleNext = () => {
  const d = new Date(at(10, 0).getTime() + 3 * 86400000);
  return { title: "Point d'équipe", start: d.toISOString(), end: new Date(d.getTime() + 30 * MIN).toISOString() };
};
const SAMPLES = [
  () => ({ now: at(14, 42), events: [allDay("Congé"), ...day()] }),
  () => ({ now: at(16, 52), events: day() }),
  () => ({ now: at(21, 29), events: day() }),
  () => ({ now: at(10, 5), events: [allDay("Congé")] }),
  () => ({ now: at(10, 5), events: [] }),
  () => ({ now: at(10, 40), events: day("Revue de sprint et rétrospective") }),
];

// The dialogs are windows, so they can be moved; without a key they open centered every time. Under
// them, a frameless window over the whole app dims it as a dialog's backdrop does (black at 35%)
// and closes them when pressed. Module state: every view shares it.
let modalId = null, backdropId = null, viewport = { width: 1440, height: 900 };

const MODAL_KEY = "calendar-day.modal";
// Bumped by the setup on every change: the island and the side block read the sources again.
const REV_KEY = "calendar-day.rev";
const STATE_TOKEN = { success: "ansi2", failed: "ansi1", warning: "ansi3", refreshing: "working", none: "dim" };
const stateIcon = (t, state, size = 12) => svg(`state-icons/${state}.svg`).size(size).flex_none().text_color(t[STATE_TOKEN[state]]);
const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;

function openModal(width, height, p) {
  closeModal();
  backdropId = openOverlay({ mod: "calendar-day", kind: "window", frame: "none", width: viewport.width, height: viewport.height, at: { x: 0, y: 0 }, props: { backdrop: true } });
  modalId = openOverlay({ mod: "calendar-day", kind: "window", width, height, props: { ...p, backdropId } });
  // Also kept where every view (and a reloaded mod) finds them: a backdrop must never outlive its dialog.
  setShared(MODAL_KEY, { modal: modalId, backdrop: backdropId });
}

function closeModal() {
  const kept = shared(MODAL_KEY) ?? {};
  for (const id of new Set([modalId, backdropId, kept.modal, kept.backdrop, props()?.overlay, props()?.backdropId])) if (id) closeOverlay(id);
  modalId = backdropId = null;
  if (kept.modal || kept.backdrop) setShared(MODAL_KEY, null);
}

export default class CalendarDay extends View {
  init(_props, cx) {
    // A backdrop closes itself once it isn't the open dialog's any more (closed some other way, mod reloaded).
    if (props()?.backdrop) cx.timer.every(1000, () => { if (shared(MODAL_KEY)?.backdrop !== props().overlay) closeOverlay(props().overlay); });
    this.data = null;
    this.failed = false;
    this.fw = {};
    if (props()?.event || props()?.morning) { this.keys = cx.focus_handle(); this.keys.focus(); }
    if (props()?.alert) return this.initAlert(cx);
    if (props()?.setup) return checking() ? undefined : this.initSetup(cx);
    if (props()?.morning && !checking()) cx.spawn(async (cx) => { this.cfg = await readConfig(); cx.notify(); });
    if (props()?.event || props()?.morning || props()?.backdrop || checking()) return;
    if (props()?.bar) {
      cx.timer.every(30000, (cx) => { this.tick(); cx.notify(); });
      cx.spawn(async (cx) => { for (;;) this.command(await nextCommand(), cx); });
    }
    this.alerted = new Map();
    this.rev = shared(REV_KEY);
    this.load(cx);
    cx.timer.every(60000, (cx) => { if (window()?.visible !== false) this.load(cx); });
    cx.timer.every(1000, (cx) => { if (shared(REV_KEY) !== this.rev) { this.rev = shared(REV_KEY); this.load(cx); } });
  }

  load(cx) {
    cx.spawn(async (cx) => {
      try {
        this.cfg = await readConfig();
        if (!this.cfg) {
          const first = await firstConfig(cx);
          this.cfg = first.cfg;
          // The island saves the first setup, and opens the setup window (in sight) when there was nothing to go on.
          if (props()?.bar && (first.migrated || window()?.visible !== false)) {
            await writeConfig(first.cfg);
            if (!first.migrated) this.openSetup();
          }
        }
        this.data = await readAll(this.cfg, cx);
        this.failed = false;
        if (props()?.bar) this.tick();
      } catch { this.failed = true; }
      cx.notify();
    });
  }

  openSetup() {
    openModal(640, 660, { setup: true });
  }

  // The popup's height is not automatic: one line per field, capped (the card scrolls).
  // Header 42, a 22 px line per field, the bordered footer 54; the body scrolls past 560.
  detailsHeight(e) {
    const att = Math.min(e.attendees?.length ?? 0, 12);
    const notes = e.notes ? Math.min(Math.ceil(e.notes.length / 48), 12) : 0;
    const h = 42 + 20 + 22 + 22 + (e.location ? 30 : 0) + (e.organizer ? 30 : 0) + (att ? 8 + att * 20 : 0) + (notes ? 8 + notes * 19 : 0) + 54;
    return Math.max(300, Math.min(h, 560));
  }

  open(e) {
    openModal(480, this.detailsHeight(e), { event: e });
  }

  // Bar mode, every 30 s and after each read: the morning popup (first time Herdr is used each day,
  // from 5 h) and the alerts (10 min and 1 min before, at the start, or when the one under way runs over).
  tick() {
    const now = new Date(), d = this.data;
    if (!d || d.error || d.none || !this.alerted) return;
    const events = d.events ?? [];
    if (now.getHours() >= 5 && shared("calendar.morning") !== dayKey(now) && window()?.visible !== false) {
      setShared("calendar.morning", dayKey(now));
      this.morning();
    }
    const snooze = shared("calendar.snooze");
    if (snooze && snooze.at <= now.getTime()) {
      setShared("calendar.snooze", null);
      const e = events.find((x) => evKey(x) === snooze.key);
      if (e && new Date(e.end) > now) this.alert("now", e);
    }
    const alerts = this.cfg?.alerts;
    if (alerts?.enabled === false) return;
    for (const e of timed(events)) {
      const left = new Date(e.start) - now;
      const stage = left > MIN && left <= 10 * MIN ? "10" : left > 0 && left <= MIN ? "1" : left <= 0 && left > -2 * MIN ? "now" : null;
      const seen = this.alerted.get(evKey(e)) ?? new Set();
      if (!stage || seen.has(stage) || (stage === "10" && seen.has("1"))) continue;
      seen.add(stage); this.alerted.set(evKey(e), seen);
      let running = stage === "now" ? timed(events).find((x) => x !== e && new Date(x.start) < new Date(e.start) && new Date(x.end) > now) : null;
      if (running && alerts?.kinds?.overlap === false) running = null;
      const kind = running ? "overlap" : stage;
      if (alerts?.kinds?.[kind] !== false) this.alert(kind, e, running);
    }
  }

  // calendar-day.setup opens the setup window; calendar-day.morning reopens the morning popup;
  // calendar-day.alerts plays the five alerts, 5 s apart.
  // calendar-day.demo walks the island (and its card) through sample states, then back to the real day;
  // calendar-day.morning-demo and calendar-day.morning-empty open the popup on a sample day.
  command(c, cx) {
    if (c === "setup") return this.openSetup();
    if (c === "morning") return this.morning();
    if (c === "morning-demo") return this.morning({ now: at(8, 48), events: [allDay("Télétravail"), allDay("Fin de sprint"), ...day()] });
    if (c === "morning-empty") return this.morning({ now: at(9, 10), events: [allDay("Congé")], next: sampleNext() });
    if (c === "demo") { this.demo = ((this.demo ?? 0) + 1) % (SAMPLES.length + 1); return cx.notify(); }
    if (c !== "alerts") return;
    const now = new Date(), rel = (title, from, mins, more) => ev(title, now.getHours(), now.getMinutes() + from, mins, more);
    const demo = rel("Démo client", 10, 45, VISIO), running = rel("Revue de sprint", -34, 60, VISIO);
    [["10", demo], ["1", demo], ["now", rel("Démo client", 0, 45, VISIO)], ["now", rel("Atelier IA", 0, 90, { location: "Salle de réunion" })], ["overlap", rel("Point d'équipe", -4, 30, VISIO), running]]
      .forEach(([k, e, other], i) => cx.timer.after(i * 5000 + 1, () => this.alert(k, e, other)));
  }

  // The real day, or the sample state calendar-day.demo is on.
  view() {
    if (!this.demo) return { now: new Date(), events: this.data?.events ?? [], next: this.data?.next ?? null };
    return { next: sampleNext(), ...SAMPLES[this.demo - 1]() };
  }

  // One alert window at a time: a new one closes the last.
  alert(kind, e, other = null) {
    const { width: vw, height: vh } = this.vp ?? { width: 1440, height: 900 };
    playAlert(kind, this.cfg);
    const buttons = kind === "overlap" || (kind !== "10" && firstLink(e));
    const lines = kind === "overlap" ? Math.ceil(alertText(kind, e, other, new Date()).body.length / 46) : 1;
    const height = 24 + Math.max(28, 18 + 17 * lines + (buttons ? 36 : 0));
    // Where Herdr's own toasts go: the bottom right corner.
    // No key: a keyed window reopens where the last one was, and a taller alert would run past the bottom.
    if (this.alertId) closeOverlay(this.alertId);
    this.alertId = openOverlay({ mod: "calendar-day", kind: "window", frame: "none", width: 380, height,
      at: { x: Math.max(0, vw - 380 - 12), y: Math.max(0, vh - height - 12) }, props: { alert: { kind, e, other } } });
  }

  morning({ events, now, next } = this.view()) {
    const n = Math.min(timed(events).length, 8), all = events.filter((e) => e.allDay).length;
    const body = n ? (all ? 38 : 0) + 12 + n * 58 - 6 : (all ? 6 + all * 58 : 0) + 90 + (next ? 22 : 0);
    openModal(600, 40 + 48 + body + 50, { morning: events, now: now.toISOString(), next });
  }

  // The reminders (10 min, 1 min) go away on their own; "commence" and "déborde" wait for an action.
  initAlert(cx) {
    this.start = Date.now();
    if (["10", "1"].includes(props().alert.kind)) cx.timer.every(100, (cx) => {
      if (Date.now() - this.start > ALERT_MS) closeOverlay(props().overlay); else cx.notify();
    });
  }

  // Esc closes it, as it did a dialog. Only a press on the header moves the window: the header marks
  // its presses (children see them first), the root stops every other one.
  modal(el) {
    return el.track_focus(this.keys).on_key_down((e, cx) => { if (e.key === "escape") { closeModal(); cx.stop_propagation(); } })
      .on_mouse_down("left", (_e, cx) => { if (!this.headPress) cx.stop_propagation(); this.headPress = false; });
  }

  button(t, id, label, primary, onClick, { sm = false, icon = null } = {}) {
    return div().id(id).flex_none().h(sm ? 28 : 34).px(sm ? 10 : 14).flex().items_center().gap(6).rounded(sm ? 7 : 9).cursor_pointer().text_size(sm ? 12 : 13).font_semibold()
      .bg(primary ? t.accent : t.foreground + "12").text_color(primary ? t.accent_foreground ?? t.background : t.foreground)
      .hover((s) => s.opacity(0.88)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); })
      .when(Boolean(icon), (el) => el.child(svg(`mods/calendar-day/${icon}.svg`).size(14).flex_none()))
      .child(label);
  }

  iconButton(t, id, size, icon, name, tip, onClick) {
    return div().id(id).size(size).flex_none().rounded(8).flex().items_center().justify_center().text_color(t.muted).cursor_pointer().tooltip(tip)
      .hover((s) => s.bg(t.hover).text_color(t.foreground)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); })
      .child(svg(`mods/calendar-day/${name}.svg`).size(icon));
  }

  closeButton(t, id, size, icon, close) {
    return div().id(id).size(size).flex_none().rounded(8).flex().items_center().justify_center().text_color(t.muted).cursor_pointer()
      .hover((s) => s.bg(t.hover).text_color(t.foreground)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => close())
      .child(svg("mods/calendar-day/x.svg").size(icon));
  }

  renderAlert() {
    const t = theme(), { kind, e, other } = props().alert, close = () => closeOverlay(props().overlay);
    const link = firstLink(e), sm = { sm: true };
    const tone = kind === "overlap" ? t.ansi1 : kind === "1" ? t.ansi3 : t.accent;
    const { title, body } = alertText(kind, e, other, new Date(this.start));
    const join = (label) => this.button(t, "al-join", label, true, () => { openUrl(link); close(); }, sm);
    const snooze = () => { setShared("calendar.snooze", { key: evKey(e), at: Date.now() + 5 * MIN }); close(); };
    let actions = [];
    if (kind === "overlap") actions = [link ? join("Rejoindre le suivant") : null, this.button(t, "al-ignore", "Ignorer", false, close, sm)];
    else if (kind === "now" && link) actions = [join("Rejoindre"), this.button(t, "al-snooze", "Rappeler dans 5 min", false, snooze, sm)];
    else if (kind === "1" && link) actions = [join("Rejoindre")];
    const shown = actions.filter(Boolean);
    const left = ["10", "1"].includes(kind) ? Math.max(0, 1 - (Date.now() - this.start) / ALERT_MS) : null;
    return h_flex().id("cal-alert").relative().size_full().pl(12).pr(10).py(11).gap(11).items_start().bg(t.popover).rounded(8).border_1()
      .border_color(kind === "10" || kind === "now" ? t.border : tone + "66").overflow_hidden()
      .child(div().size(28).flex_none().rounded(8).bg(tone + (tone === t.accent ? "26" : "1f")).flex().items_center().justify_center().child(svg("mods/calendar-day/calendar.svg").size(15).text_color(tone)))
      .child(v_flex().flex_1().min_w(0)
        .child(div().truncate().text_size(13).line_height("16px").font_semibold().text_color(t.foreground).child(title))
        .child(div().mt(2).text_size(12).line_height("17px").text_color(t.muted).when(kind === "overlap", (el) => el.whitespace_normal()).when(kind !== "overlap", (el) => el.truncate()).child(body))
        .when(shown.length > 0, (el) => el.child(h_flex().mt(8).gap(6).children(shown))))
      .child(this.closeButton(t, "al-close", 22, 13, close))
      .when(left !== null, (el) => el.child(div().absolute().top(0).left(0).h_full().w(Math.round(378 * left)).overflow_hidden()
        // overflow doesn't clip to a radius: the bar is the bottom border of a rounded box, so it follows the corners
        .child(div().absolute().top(0).left(0).w(378).h_full().rounded(7).border_b(2).border_color(tone))));
  }

  renderMorning() {
    const t = theme(), events = props().morning, close = () => closeModal(), now = new Date(props().now ?? Date.now());
    const list = timed(events).slice(0, 8), all = events.filter((e) => e.allDay);
    const f = focus(events, now), busy = list.reduce((n, e) => n + (new Date(e.end) - new Date(e.start)), 0);
    const line = (start, title, sub, subColor) => [
      v_flex().min_w(56).flex_none().whitespace_nowrap().children(start),
      v_flex().flex_1().min_w(0)
        .child(div().truncate().text_size(14).line_height("18px").font_semibold().text_color(t.foreground).child(title))
        .child(div().truncate().text_size(12).line_height("15px").text_color(subColor).child(sub))];
    const row = (e, i) => {
      const next = f?.e === e, link = firstLink(e), start = new Date(e.start), end = new Date(e.end), where = place(e);
      let sub = link ? "Visio" : where ? `${where}, sans visio` : "Sans visio";
      if (next) sub = `${f.live ? `En cours · reste ${span(f.ms)}` : `Prochain · dans ${span(f.ms)}`}${link ? " · visio" : where ? ` · ${where}` : ""}`;
      return h_flex().id(`mo-${i}`).h(52).flex_none().px(12).gap(14).items_center().rounded(10).border_1().border_color(next ? t.accent + "55" : "#00000000").when(next, (el) => el.bg(t.accent + "1f"))
        .children(line([
          div().font_family(MONO).text_size(13).line_height("17px").font_medium().text_color(t.foreground).child(hhmm(start)),
          div().text_size(12).line_height("15px").text_color(t.muted).child(span(end - start))], e.title, sub, next ? t.accent : t.muted))
        .when(Boolean(link), (el) => el.child(this.button(t, `mo-join-${i}`, "Rejoindre", next, () => { openUrl(link); close(); }, { sm: true, icon: "video" })));
    };
    const chip = (e, i) => div().id(`mo-ad-${i}`).flex_none().px(9).py(2).rounded_full().bg(i ? t.foreground + "12" : t.ansi10 + "1f").text_size(12).font_semibold().text_color(i ? t.muted : t.ansi10).child(e.title);
    const wholeDay = (e, i) => h_flex().id(`mo-ad-${i}`).h(52).flex_none().px(12).gap(14).items_center().rounded(10).border_1().border_color(t.ansi10 + "40").bg(t.ansi10 + "14")
      .children(line([div().text_size(12).line_height("15px").text_color(t.ansi10).child("Jour entier")], e.title, "toute la journée", t.muted));
    const count = list.length ? `${list.length} rendez-vous · ${span(busy)} en réunion` : "aucun rendez-vous";
    return v_flex().id("cal-morning").size_full().p(20).bg(t.popover).text_color(t.foreground)
      .child(h_flex().id("mo-head").h(68).flex_none().mt(-20).mx(-20).pt(20).px(20).gap(8).items_start().cursor_grab().on_mouse_down("left", () => { this.headPress = true; })
        .child(v_flex().flex_1().min_w(0)
          .child(div().text_size(18).line_height("24px").font_bold().child("Ta journée"))
          .child(div().truncate().text_size(12).line_height("18px").text_color(t.muted).child(`${fullDay(now)} · ${count}`)))
        .child(this.iconButton(t, "mo-setup", 28, 15, "settings", "Réglages du calendrier", () => this.openSetup()))
        .child(this.closeButton(t, "mo-x", 28, 15, close)))
      .when(list.length > 0 && all.length > 0, (el) => el.child(h_flex().h(26).flex_none().mt(12).gap(8).items_center().overflow_hidden()
        .children(all.map(chip)).child(div().flex_none().text_size(12).text_color(t.muted).child("toute la journée"))))
      .when(list.length > 0, (el) => el.child(v_flex().id("mo-list").flex_1().min_h(0).mt(12).gap(6).overflow_y_scrollbar().children(list.map(row))))
      .when(list.length === 0, (el) => el
        .when(all.length > 0, (el) => el.child(v_flex().flex_none().mt(12).gap(6).children(all.map(wholeDay))))
        .child(v_flex().flex_1().min_h(0).pt(26).pb(10).gap(6).items_center()
          .child(svg("mods/calendar-day/calendar.svg").size(28).flex_none().text_color(t.dim))
          .child(div().text_size(14).line_height("20px").font_semibold().child("Rien de prévu aujourd'hui"))
          .when(Boolean(props().next), (el) => el.child(div().text_size(12).line_height("18px").text_color(t.muted).child(nextLine(props().next))))))
      .child(h_flex().h(34).flex_none().mt(16).gap(8).items_center()
        .child(h_flex().flex_1().gap(5).items_center().text_size(12).text_color(t.muted)
          .child(div().px(6).py(1).rounded(5).bg(t.foreground + "12").font_family(MONO).child("Échap")).child("pour fermer"))
        .when(Boolean(calendarApp(this.cfg)), (el) => el.child(this.button(t, "mo-cal", "Ouvrir le calendrier", false, () => { calendarApp(this.cfg)?.(); close(); })))
        .child(this.button(t, "mo-close", "Fermer", true, close)));
  }

  // The day as a gauge: a block per event (past dimmed, the one in focus coloured, later ones half accent),
  // a line for now. A day with only an all-day event fills the whole track.
  frise(key, t, events, now, h) {
    const w = this.fw[key] ?? 0, { from, to } = range(events), list = timed(events), f = focus(events, now);
    const x = (d) => Math.max(0, Math.min(w, ((hours(d) - from) / (to - from)) * w));
    const tone = f?.live ? t.accent : f && f.ms <= 10 * MIN ? t.ansi3 : t.done;
    const blocks = w ? list.map((e) => {
      const s = new Date(e.start), end = new Date(e.end);
      const c = end <= now ? t.foreground + "38" : f?.e === e ? tone : t.accent + "73";
      return div().absolute().top(0).left(x(s)).w(Math.max(3, x(end) - x(s))).h(h).rounded(2).bg(c);
    }) : [];
    return div().id(`fr-${key}`).relative().w_full().h(h).flex_none().rounded(3).bg(t.foreground + "14")
      .on_size_change((size, cx) => { const v = Math.floor(size.width); if (v !== this.fw[key]) { this.fw[key] = v; cx.notify(); } })
      .when(!list.length && events.some((e) => e.allDay), (el) => el.child(div().absolute().top(0).left(0).w_full().h(h).rounded(3).bg(t.ansi10 + "80")))
      .children(blocks)
      .when(w > 0 && hours(now) >= from && hours(now) <= to, (el) => el.child(div().absolute().top(-3).left(x(now) - 1).w(2).h(h + 6).rounded(1).bg(t.foreground)));
  }

  // The day under the island, on hover: frieze with hours, all-day events, the list.
  card(t, events, now) {
    const list = timed(events), f = focus(events, now), { from, to } = range(events), w = this.fw.card ?? 0;
    const past = list.filter((e) => new Date(e.end) <= now).length;
    const marks = [];
    for (let hr = from; hr < to - 1; hr += 4) marks.push(hr);
    marks.push(to);
    const mark = (hr, i) => {
      const label = `${hr} h`, el = div().absolute().top(0).child(label);
      if (i === 0) return el.left(0);
      if (i === marks.length - 1) return el.right(0);
      return el.left(((hr - from) / (to - from)) * w - label.length * 3.6);
    };
    const row = (e, i) => {
      const s = new Date(e.start), end = new Date(e.end), over = end <= now, live = f?.live && f.e === e;
      return h_flex().id(`cc-${i}`).h(32).flex_none().px(8).gap(10).items_center().rounded(8).cursor_pointer().text_size(13)
        .when(live, (el) => el.bg(t.accent + "1f")).hover((st) => st.bg(t.hover)).on_click(() => this.open(e))
        .child(div().w(40).flex_none().font_family(MONO).text_size(12).text_color(over ? t.dim : t.muted).child(hhmm(s)))
        .child(div().flex_1().min_w(0).truncate().text_color(over ? t.dim : t.foreground).when(over, (el) => el.line_through()).when(live, (el) => el.font_semibold()).child(e.title))
        .child(div().flex_none().text_size(12).text_color(live ? t.accent : over ? t.dim : t.muted).child(live ? `reste ${span(f.ms)}` : span(end - s)));
    };
    const all = events.filter((e) => e.allDay);
    return v_flex().mt(6).w(this.bw ?? 300).max_h(420).p(8).rounded(14).border_1().border_color(t.border).bg(t.popover).shadow_lg().text_color(t.foreground)
      .child(h_flex().h(30).flex_none().px(8).gap(8).items_center()
        .child(div().flex_none().text_size(13).font_semibold().child("Aujourd'hui"))
        .child(div().flex_1().text_size(12).text_color(t.muted).child(dayLabel(now)))
        .when(past > 0, (el) => el.child(div().flex_none().text_size(12).text_color(t.muted).child(`${past} terminé${past > 1 ? "s" : ""}`)))
        .child(this.iconButton(t, "cc-setup", 22, 13, "settings", "Réglages du calendrier", () => this.openSetup()).mr(-4)))
      .when(list.length > 0, (el) => el.child(v_flex().flex_none().px(8).pt(6).pb(4)
        .child(this.frise("card", t, events, now, 8))
        .child(div().relative().h(16).mt(6).w_full().font_family(MONO).text_size(12).text_color(t.dim).children(w ? marks.map(mark) : []))))
      .when(all.length > 0, (el) => el.child(h_flex().h(30).flex_none().px(8).gap(8).items_center().overflow_hidden()
        .children(all.map((e, i) => div().id(`cad-${i}`).flex_none().px(9).py(2).rounded_full().bg(t.ansi10 + "1f").text_size(12).font_semibold().text_color(t.ansi10).child(e.title)))
        .child(div().flex_none().text_size(12).text_color(t.muted).child("toute la journée"))))
      .child(v_flex().id("cc-list").flex_1().min_h(0).overflow_y_scrollbar()
        .children(list.length || all.length ? list.map(row) : [div().h(32).px(8).flex().items_center().text_size(12).text_color(t.muted).child("Rien de prévu")]));
  }

  // props.bar: an island over the right column. The event under way or the next one, its labelled time, the frieze.
  bar(t) {
    const { events, now, next } = this.view(), d = this.demo ? { events } : this.data;
    const f = focus(events, now), soon = f && !f.live && f.ms <= 10 * MIN;
    let title, word = null, value = null;
    if (d?.none) title = "Configurer le calendrier";
    else if (this.failed || d?.error) title = d?.error === "Accès au calendrier refusé" ? d.error : "Calendrier indisponible";
    else if (!d) title = "Lecture…";
    else if (f) { title = f.e.title; word = f.word; value = span(f.ms); }
    else if (timed(events).length) title = "Journée terminée";
    else title = events.find((e) => e.allDay)?.title ?? "Rien de prévu";
    if (!f && next && d && !d.error) value = `${DAYS[new Date(next.start).getDay()]} ${hhmm(new Date(next.start))}`;
    const ready = Boolean(d) && !d.error && !d.none, setup = !this.demo && (d?.none || this.failed || Boolean(d?.error));
    const island = v_flex().id("cal-bar").w_full().h(this.bh ?? 44).px(12).gap(6).justify_center().rounded(14).border_1().border_color(t.border).bg(islandFill(t.chrome))
      .when(ready && !shared("drag"), (el) => el.hover((s) => s.border_color(t.accent + "8c"))) // not a drop target: no highlight mid-drag
      .when(Boolean(f), (el) => el.cursor_pointer().on_click(() => this.open(f.e)))
      .when(setup, (el) => el.cursor_pointer().hover((s) => s.border_color(t.accent + "8c")).on_click(() => this.openSetup()))
      .child(h_flex().gap(10).items_center()
        .child(div().flex_1().min_w(0).truncate().text_size(13).line_height("16px").font_semibold().text_color(t.foreground).child(title))
        .when(Boolean(value), (el) => el.child(h_flex().flex_none().gap(5).items_baseline()
          .when(Boolean(word), (el) => el.child(div().text_size(12).text_color(t.muted).child(word)))
          .child(div().font_family(MONO).text_size(13).line_height("16px").font_medium().text_color(soon ? t.ansi3 : f ? t.foreground : t.muted).child(value)))))
      .when(ready, (el) => el.child(this.frise("bar", t, events, now, 6)));
    if (!ready || shared("drag")) return island; // no day card mid-drag
    return div().size_full().on_size_change((size, cx) => { const h = Math.round(size.height), w = Math.round(size.width); if (h !== this.bh || w !== this.bw) { this.bh = h; this.bw = w; cx.notify(); } }).child(HoverCard.new("cal-card").w_full().anchor("top_right").open_delay(150).close_delay(250).trigger(island).content(this.card(t, events, now)));
  }

  renderDetails() {
    const t = theme(), e = props().event, close = () => closeModal();
    const start = new Date(e.start), end = new Date(e.end);
    const link = firstLink(e);
    const attendees = e.attendees ?? [];
    const mono = "JetBrainsMono Nerd Font";
    const field = (label, value) => h_flex().gap(12).items_start()
      .child(div().w(96).flex_none().pt(2).text_size(10.5).font_semibold().text_color(t.dim).child(label))
      .child(div().flex_1().min_w(0).child(value));
    const button = (id, label, primary, onClick) => div().id(id).h(30).px(14).flex().items_center().rounded(8).cursor_pointer().text_size(12.5).font_semibold()
      .bg(primary ? t.accent : t.foreground + "12").text_color(primary ? t.accent_foreground ?? t.background : t.foreground).hover((s) => s.opacity(0.88)).on_click(onClick).child(label);
    return v_flex().id("cal-details").size_full().min_h(0).bg(t.popover).text_color(t.foreground).text_size(12.5)
      .child(h_flex().id("cal-details-head").flex_none().px(16).pt(14).pb(8).items_center().gap(10).cursor_grab().on_mouse_down("left", () => { this.headPress = true; })
        .child(div().size(28).flex_none().rounded(8).bg(t.done + "26").flex().items_center().justify_center().child(svg("mods/calendar-day/calendar.svg").size(15).text_color(t.done)))
        .child(div().flex_1().min_w(0).truncate().text_size(14.5).font_semibold().tooltip(e.title).child(e.title))
        .child(div().id("x-close").flex_none().px(5).rounded(5).border_1().border_color(t.foreground + "24").cursor_pointer().font_family(mono).text_size(10.5).text_color(t.dim)
          .hover((s) => s.text_color(t.foreground)).tooltip("Fermer").on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => close()).child("Esc")))
      .child(v_flex().id("cal-details-body").flex_1().min_h(0).px(16).pt(4).pb(10).gap(8).overflow_y_scrollbar()
        .child(field("Quand", div().text_color(t.foreground)
          .child(e.allDay ? `${dayLabel(start)} · toute la journée` : h_flex().gap(6).child(div().font_family(mono).child(`${hhmm(start)} – ${hhmm(end)}`)).child(div().text_color(t.dim).child(dayLabel(start))))))
        .child(field("Agenda", div().text_color(t.muted).child(e.calendar ?? "")))
        .when(Boolean(e.location), (el) => el.child(field("Lieu", div().text_color(t.foreground).child(e.location))))
        .when(Boolean(e.organizer), (el) => el.child(field("Organisateur", div().text_color(t.foreground).child(e.organizer))))
        .when(attendees.length > 0, (el) => el.child(field(`Participants (${attendees.length})`, v_flex().gap(2)
          .children(attendees.slice(0, 12).map((a) => h_flex().gap(8).h(18).items_center()
            .child(svg(`mods/calendar-day/${STATUS[a.status]?.[0] ?? "minus"}.svg`).size(12).flex_none().text_color(a.status === 2 ? t.ansi2 : a.status === 3 ? t.ansi1 : t.dim))
            .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(a.name || "—"))))
          .when(attendees.length > 12, (el) => el.child(div().text_size(11).text_color(t.dim).child(`+ ${attendees.length - 12} autres`))))))
        .when(Boolean(e.notes), (el) => el.child(field("Notes", div().text_color(t.muted).line_height(1.5).child(e.notes.slice(0, 600))))))
      .child(h_flex().px(16).py(12).gap(8).justify_end().border_t(1).border_color(t.foreground + "14")
        .child(button("cal-close", "Fermer", false, () => close()))
        .when(Boolean(link), (el) => el.child(button("cal-open-link", "Ouvrir la réunion", true, () => { openUrl(link); close(); }))));
  }

  // The setup window (props.setup): sources, the calendars each one shows, alerts. Every change is saved at once.
  initSetup(cx) {
    this.keys = cx.focus_handle(); this.keys.focus();
    this.nameIn = InputState.new({ placeholder: "Nom, ex. Perso" });
    this.urlIn = InputState.new({ placeholder: "https://… ou webcal://…" });
    for (const input of [this.nameIn, this.urlIn]) {
      input.on("change", (_e, cx) => { if (this.test?.state !== "refreshing") this.test = null; cx.notify(); });
      input.on("submit", (_e, cx) => this.submitIcal(cx));
    }
    this.form = null; this.test = null; this.status = {};
    cx.spawn(async (cx) => {
      this.cfg = (await readConfig()) ?? (await firstConfig(cx)).cfg;
      cx.notify();
      this.outlook = await outlookInstalled();
      await this.refresh(cx);
    });
  }

  // What each enabled source gives, every calendar included.
  async refresh(cx) {
    this.reading = true; cx.notify();
    const r = await readAll({ ...this.cfg, hidden: [] }, cx).catch(() => null);
    this.status = r?.sources ?? {}; this.reading = false;
    cx.notify();
  }

  save(cx, change) {
    change(this.cfg);
    cx.notify();
    cx.spawn(async (cx) => {
      try { await writeConfig(this.cfg); this.saveError = null; setShared(REV_KEY, Date.now()); } catch { this.saveError = "Réglages non enregistrés : le fichier data/calendar-day.json est illisible"; }
      await this.refresh(cx);
    });
  }

  editIcal(src, cx, google = false) {
    this.form = { id: src?.id ?? null, google: google || Boolean(src?.google) };
    this.test = null;
    this.nameIn.set_value(src?.name ?? "");
    this.urlIn.set_value("");
    (src ? this.nameIn : this.urlIn).focus();
    cx.notify();
  }

  // Read before it is saved: an address that gives no calendar is not kept.
  submitIcal(cx) {
    if (!this.form || this.test?.state === "refreshing") return;
    const editing = this.cfg.sources.find((s) => s.id === this.form.id);
    const url = this.urlIn.value().trim() || editing?.url || "";
    if (!url) { this.test = { state: "failed", text: "Colle l'adresse iCal de l'agenda" }; return cx.notify(); }
    if (this.form.google && !GOOGLE_ICAL.test(httpUrl(url))) { this.test = { state: "failed", text: "Ce n'est pas une adresse Google Agenda : copie « Adresse secrète au format iCal »" }; return cx.notify(); }
    const src = { id: editing?.id ?? `ical-${Date.now().toString(36)}`, type: "ical", enabled: true, name: this.nameIn.value().trim(), url, ...(this.form.google ? { google: true } : {}) };
    this.test = { state: "refreshing", text: "Lecture de l'agenda…" };
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await testIcal(src, cx);
        src.name ||= r.calendars[0];
        this.test = { state: "success", text: `${src.name} : ${plural(r.events.length, "événement")} aujourd'hui` };
        this.form = null; this.nameIn.set_value(""); this.urlIn.set_value("");
        this.save(cx, (c) => { c.sources = editing ? c.sources.map((s) => (s.id === src.id ? src : s)) : [...c.sources, src]; });
      } catch (e) {
        this.test = { state: "failed", text: e?.message || "Lecture impossible" };
        cx.notify();
      }
    });
  }

  toggle(t, id, on, onChange, enabled = true) {
    return Switch.new(id).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).checked(on).disabled(!enabled).on_change((v, cx) => onChange(v, cx))
      .w(30).h(18).p(2).flex().flex_none().rounded_full().bg(on ? t.accent : t.foreground + "24").when(on, (el) => el.justify_end())
      .when(enabled, (el) => el.cursor_pointer()).when(!enabled, (el) => el.opacity(0.45))
      .child(div().size(14).rounded_full().bg(on ? t.accent_foreground ?? t.background : t.muted));
  }

  sourceCard(t, src) {
    const st = this.status[src.id], icon = { macos: "calendar", ical: "link", outlook: "mail" }[src.type];
    const missing = src.type === "outlook" && this.outlook === false;
    let state = null, sub;
    if (missing) { state = "warning"; sub = OUTLOOK_MISSING; }
    else if (!src.enabled) sub = "désactivée";
    else if (st?.error) { state = "failed"; sub = st.error; }
    else if (!st) { state = "refreshing"; sub = "Lecture…"; }
    else { state = "success"; sub = `${plural(st.calendars.length, "agenda")} · ${plural(st.count, "événement")} aujourd'hui`; }
    if (src.type === "ical") sub = `${masked(src.url)} · ${sub}`;
    const hidden = new Set(this.cfg.hidden), cals = src.enabled && !missing ? st?.calendars ?? [] : [];
    const setHidden = (cal, shown, cx) => this.save(cx, (c) => { c.hidden = c.hidden.filter((k) => k !== `${src.id}|${cal}`).concat(shown ? [] : [`${src.id}|${cal}`]); });
    return v_flex().id(`su-src-${src.id}`).flex_none().p(8).gap(4).rounded(10).bg(t.foreground + "0a")
      .child(h_flex().gap(10).items_center()
        .child(this.toggle(t, `su-on-${src.id}`, src.enabled && !missing, (v, cx) => this.save(cx, (c) => { c.sources.find((s) => s.id === src.id).enabled = v; }), !missing))
        .child(svg(`mods/calendar-day/${icon}.svg`).size(15).flex_none().text_color(src.enabled ? t.accent : t.dim))
        .child(v_flex().flex_1().min_w(0)
          .child(div().truncate().text_size(13).line_height("17px").font_semibold().child(src.type === "ical" ? src.name || TYPES.ical : TYPES[src.type]))
          .child(h_flex().gap(5).items_center().min_w(0)
            .when(Boolean(state), (el) => el.child(stateIcon(t, state, 11)))
            .child(div().flex_1().min_w(0).truncate().text_size(12).line_height("15px").text_color(state === "failed" ? t.ansi1 : t.muted).tooltip(sub).child(sub))))
        .when(src.type === "ical", (el) => el.child(this.iconButton(t, `su-edit-${src.id}`, 26, 13, "pencil", "Modifier", (cx) => this.editIcal(src, cx))))
        .child(this.iconButton(t, `su-del-${src.id}`, 26, 13, "trash", "Retirer la source", (cx) => this.save(cx, (c) => {
          c.sources = c.sources.filter((s) => s.id !== src.id);
          c.hidden = c.hidden.filter((k) => !k.startsWith(`${src.id}|`));
        }))))
      .when(cals.length > 0, (el) => el.child(v_flex().pl(40).pt(2).gap(2).children(cals.map((cal, i) => h_flex().id(`su-cal-${src.id}-${i}`).h(26).gap(10).items_center()
        .child(this.toggle(t, `su-cal-on-${src.id}-${i}`, !hidden.has(`${src.id}|${cal}`), (v, cx) => setHidden(cal, v, cx)))
        .child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(hidden.has(`${src.id}|${cal}`) ? t.muted : t.foreground).child(cal))))));
  }

  icalForm(t) {
    const editing = this.cfg.sources.find((s) => s.id === this.form.id), busy = this.test?.state === "refreshing";
    const field = (label, input) => h_flex().gap(10).items_center()
      .child(div().w(70).flex_none().text_size(12).text_color(t.muted).child(label))
      .child(div().flex_1().min_w(0).h(30).px(10).flex().items_center().rounded(7).bg(t.foreground + "0d").border_1().border_color(t.foreground + "24")
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).child(Input.new(input).flex_1().text_size(12.5).text_color(t.foreground)));
    return v_flex().id("su-form").flex_none().p(12).gap(8).rounded(10).border_1().border_color(t.accent + "55").bg(t.accent + "0f")
      .child(div().text_size(13).font_semibold().child(editing ? `Modifier ${editing.name || TYPES.ical}` : this.form.google ? "Nouvel agenda Google" : "Nouvelle adresse iCal"))
      .when(this.form.google, (el) => el.child(h_flex().pl(80).gap(10).items_center()
        .child(this.button(t, "su-google-open", "Ouvrir Google Agenda", false, () => openUrl(GOOGLE_SETTINGS), { sm: true, icon: "link" }))
        .child(div().flex_1().min_w(0).text_size(12).line_height("16px").whitespace_normal().text_color(t.muted)
          .child("À gauche, choisis l'agenda › Intégrer l'agenda › copie « Adresse secrète au format iCal », puis colle-la ici."))))
      .child(field("Nom", this.nameIn))
      .child(field("Adresse", this.urlIn))
      .when(Boolean(editing), (el) => el.child(div().pl(80).text_size(12).text_color(t.muted).child(`Actuelle : ${masked(editing.url)} · vide pour la garder`)))
      .when(!this.form.google, (el) => el.child(div().pl(80).text_size(12).line_height("16px").whitespace_normal().text_color(t.muted)
        .child("Outlook.com : Calendrier › Partagé › Publier, copie le lien ICS. Pour Google, utilise « Google Agenda ».")))
      .child(h_flex().gap(8).items_center()
        .child(h_flex().flex_1().min_w(0).gap(6).items_center()
          .when(Boolean(this.test), (el) => el.child(stateIcon(t, this.test.state)).child(div().flex_1().min_w(0).truncate().text_size(12)
            .text_color(this.test.state === "failed" ? t.ansi1 : t.muted).tooltip(this.test.text).child(this.test.text))))
        .child(this.button(t, "su-cancel", "Annuler", false, (cx) => { this.form = null; this.test = null; cx.notify(); }, { sm: true }))
        .child(this.button(t, "su-test", editing ? "Tester et enregistrer" : "Tester et ajouter", !busy, (cx) => this.submitIcal(cx), { sm: true })));
  }

  renderSetup(t) {
    const close = () => closeModal(), cfg = this.cfg, os = platform();
    const head = h_flex().id("su-head").h(68).flex_none().mt(-20).mx(-20).pt(20).px(20).gap(8).items_start().cursor_grab().on_mouse_down("left", () => { this.headPress = true; });
    const section = (title, ...children) => v_flex().flex_none().gap(6)
      .child(div().text_size(11).font_semibold().text_color(t.dim).child(title.toUpperCase())).children(children);
    if (!cfg) return v_flex().id("cal-setup").size_full().p(20).bg(t.popover).text_color(t.foreground)
      .child(head.child(div().flex_1().text_size(18).line_height("24px").font_bold().child("Calendrier")).child(this.closeButton(t, "su-x", 28, 15, close)));
    const shown = cfg.sources.filter((s) => s.enabled).reduce((n, s) => n + (this.status[s.id]?.calendars ?? []).filter((c) => !cfg.hidden.includes(`${s.id}|${c}`)).length, 0);
    const has = (type) => cfg.sources.some((s) => s.type === type);
    const add = [
      os === "macos" && !has("macos") && this.button(t, "su-add-mac", TYPES.macos, false, (cx) => this.save(cx, (c) => { c.sources.push({ id: "macos", type: "macos", enabled: true }); }), { sm: true, icon: "plus" }),
      this.button(t, "su-add-google", "Google Agenda", false, (cx) => this.editIcal(null, cx, true), { sm: true, icon: "plus" }),
      this.button(t, "su-add-ical", TYPES.ical, false, (cx) => this.editIcal(null, cx), { sm: true, icon: "plus" }),
      os === "windows" && !has("outlook") && this.button(t, "su-add-outlook", TYPES.outlook, false, (cx) => {
        if (this.outlook) this.save(cx, (c) => { c.sources.push({ id: "outlook", type: "outlook", enabled: true }); });
      }, { sm: true, icon: "plus" }).when(this.outlook === false, (el) => el.opacity(0.45).cursor_default().tooltip(OUTLOOK_MISSING)),
    ].filter(Boolean);
    const alerts = cfg.alerts;
    const row = (id, title, sub, on, onChange, enabled = true, indent = false) => h_flex().id(id).h(sub ? 40 : 30).flex_none().px(8).gap(10).items_center().rounded(8)
      .when(indent, (el) => el.ml(40).px(0))
      .child(this.toggle(t, `${id}-sw`, on && enabled, onChange, enabled))
      .child(v_flex().flex_1().min_w(0)
        .child(div().truncate().text_size(13).line_height("17px").font_semibold().text_color(enabled ? t.foreground : t.muted).child(title))
        .when(Boolean(sub), (el) => el.child(div().truncate().text_size(12).line_height("15px").text_color(t.muted).child(sub))));
    const set = (fn) => (v, cx) => this.save(cx, (c) => fn(c.alerts, v));
    const soundOff = settings()?.sounds?.enabled === false;
    const subtitle = this.reading && !Object.keys(this.status).length ? "Lecture des sources…" : `${plural(cfg.sources.length, "source")} · ${plural(shown, "agenda")} affiché${shown > 1 ? "s" : ""}`;
    return v_flex().id("cal-setup").size_full().p(20).bg(t.popover).text_color(t.foreground)
      .child(head
        .child(v_flex().flex_1().min_w(0)
          .child(div().text_size(18).line_height("24px").font_bold().child("Calendrier"))
          .child(div().truncate().text_size(12).line_height("18px").text_color(t.muted).child(subtitle)))
        .child(this.closeButton(t, "su-x", 28, 15, close)))
      // The sections sit in a flex_none column: as direct children of the scroll area they would shrink to fit it.
      .child(v_flex().id("su-body").flex_1().min_h(0).mt(8).overflow_y_scrollbar().child(v_flex().flex_none().gap(18).pb(6)
        .child(section("Sources",
          ...cfg.sources.map((s) => this.sourceCard(t, s)),
          ...(cfg.sources.length ? [] : [div().text_size(12).text_color(t.muted).child("Aucune source : ajoute un agenda pour voir ta journée.")]),
          ...(this.form ? [this.icalForm(t)] : [h_flex().flex_none().gap(8).flex_wrap().children(add)]),
          ...(!this.form && this.test?.state === "success" ? [h_flex().gap(6).items_center().child(stateIcon(t, "success")).child(div().text_size(12).text_color(t.muted).child(this.test.text))] : []),
          ...(this.saveError ? [h_flex().gap(6).items_center().child(stateIcon(t, "failed")).child(div().text_size(12).text_color(t.ansi1).child(this.saveError))] : [])))
        .child(section("Alertes",
          row("su-alerts", "Alertes de réunion", "une fenêtre en bas à droite avant et au début de chaque rendez-vous", alerts.enabled, set((a, v) => { a.enabled = v; })),
          ...KINDS.map(([k, label, sub]) => row(`su-kind-${k}`, label, sub, alerts.kinds[k], set((a, v) => { a.kinds[k] = v; }), alerts.enabled, true)),
          row("su-sound", "Son", soundOff ? "coupé dans les réglages de Herdr" : "un son court avec chaque alerte", alerts.sound, set((a, v) => { a.sound = v; }), alerts.enabled && !soundOff)))))
      .child(h_flex().h(34).flex_none().mt(16).gap(8).items_center()
        .child(h_flex().flex_1().gap(5).items_center().text_size(12).text_color(t.muted)
          .child(div().px(6).py(1).rounded(5).bg(t.foreground + "12").font_family(MONO).child("Échap")).child("pour fermer"))
        .child(this.button(t, "su-close", "Fermer", true, close)));
  }

  render() {
    if (props()?.backdrop) return div().id("cal-backdrop").size_full().bg("#00000059").on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); closeModal(); });
    if (props()?.event) return this.modal(this.renderDetails());
    if (props()?.alert) return this.renderAlert();
    if (props()?.morning) return this.modal(this.renderMorning());
    if (props()?.setup) return this.modal(this.renderSetup(theme()));
    try { viewport = this.vp = globalThis.window.viewport_size(); } catch {} // measured only while rendering; modals and alerts place themselves with it
    if (props()?.bar) return this.bar(theme());
    const t = theme();
    const now = new Date();
    const d = this.data;
    const upcoming = (d?.events ?? []).filter((e) => e.allDay || new Date(e.end) > now);
    const past = (d?.events ?? []).length - upcoming.length;
    const firstNext = (d?.events ?? []).findIndex((e) => !e.allDay && new Date(e.end) > now);
    const row = (e, i) => {
      const live = !e.allDay && new Date(e.start) <= now && now < new Date(e.end);
      const over = !e.allDay && new Date(e.end) <= now;
      return h_flex().id(`cal-ev-${i}`).gap(8).items_center().min_h(24).px(6).rounded(6).flex_none().cursor_pointer()
        .when(live, (el) => el.bg(t.raised)).hover((s) => s.bg(t.hover)).on_click(() => this.open(e))
        .child(div().w(44).flex_none().font_family("JetBrainsMono Nerd Font").text_size(11.5).text_color(live || (!over && i === firstNext) ? t.accent : t.dim).child(e.allDay ? "jour" : hhmm(new Date(e.start))))
        .child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(over ? t.dim : t.foreground).when(over, (el) => el.line_through()).child(e.title));
    };
    let body;
    if (d?.none) body = [div().id("cal-configure").text_size(11.5).text_color(t.accent).cursor_pointer().on_click(() => this.openSetup()).child("Aucune source · Configurer")];
    else if (this.failed || d?.error) body = [div().text_size(11.5).text_color(t.ansi1).child(d?.error === "Accès au calendrier refusé" ? d.error : "Calendrier indisponible")];
    else if (!d) body = [div().text_size(11.5).text_color(t.dim).child("Lecture…")];
    else if (!d.events?.length) body = [div().text_size(11.5).text_color(t.dim).child("Aucun événement")];
    else body = d.events.map(row);
    const date = dayLabel(now);
    return v_flex().size_full().rounded(13).overflow_hidden().bg(islandFill(t.chrome)).px(10).py(10).gap(6).text_color(t.foreground).on_mouse_move((e) => dragOver("calendar", e))
      .child(h_flex().px(6).items_center().justify_between().cursor_grab().on_mouse_down("left", (e) => dragPress("calendar", "Aujourd'hui", e))
        .child(div().text_size(13).font_bold().text_color(t.foreground).child("Aujourd'hui"))
        .child(h_flex().gap(4).items_center()
          .child(div().text_size(11).text_color(t.dim).tooltip(date).child(past > 0 ? `${past} terminé${past > 1 ? "s" : ""}` : date))
          .child(this.iconButton(t, "cal-setup", 20, 12, "settings", "Réglages du calendrier", () => this.openSetup()).mr(-4))))
      .child(v_flex().id("cal-list").flex_1().min_h(0).gap(2).overflow_y_scrollbar().children(body));
  }
}
