import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, HoverCard, Switch, InputState, Input } from "gpui-base";
import { settings, shared, setShared, nextCommand, theme, props, openOverlay, closeOverlay, checking, window } from "herdr";
import { dragPress, dragOver } from "./drag.js";
import { dialogKit, maxDialogH, APPLIED_MS } from "./dialog.js";
import { t, loadStrings } from "./i18n.js";
import { KINDS, typeName, outlookMissing, platform, readConfig, writeConfig, firstConfig, readAll, testIcal, outlookInstalled, masked, httpUrl, openUrl, calendarApp, playAlert, WORK_DAY, workHours, minutesOf } from "./sources.js";
const GOOGLE_SETTINGS = "https://calendar.google.com/calendar/r/settings";
const GOOGLE_ICAL = /^https:\/\/calendar\.google\.com\/calendar\/ical\/[^/]+\/(private-[^/]+|public)\/basic\.ics$/;

// The islands' fill at the opacity set in islands-workspace-chrome/settings.json, like the islands mods.
const islandFill = (c) => {
  const o = shared("islands.opacity");
  if (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  return c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0");
};


// Today's events from the sources set up in the calendar setup (sources.js): the macOS Calendar,
// iCal addresses, Outlook on Windows. A click on an event opens its details.
const names = (key, i) => t(key).split(",")[i];
const STATUS = { 2: "check", 3: "x", 4: "circle-help" };
const two = (v) => String(v).padStart(2, "0");
const hhmm = (d) => `${two(d.getHours())}:${two(d.getMinutes())}`;
const dayLabel = (d) => t("date.short", { day: names("date.days", d.getDay()), date: d.getDate(), month: names("date.months", d.getMonth()) });

// A video-call link, wherever the invitation put it.
const MEETING = /https:\/\/(?:meet\.google\.com|(?:[\w-]+\.)*zoom\.us|teams\.microsoft\.com|(?:[\w-]+\.)*webex\.com)\/[^\s<>")]+/i;
const firstLink = (e) => MEETING.exec(`${e.url} ${e.location} ${e.notes}`)?.[0] ?? (/^https?:/.test(e.url) ? e.url : null);

const MIN = 60000, MONO = "JetBrainsMono Nerd Font";
const span = (ms) => {
  const m = Math.max(1, Math.round(ms / MIN));
  return m < 60 ? t("time.min", { n: m }) : m % 60 ? t("time.hm", { h: Math.floor(m / 60), m: two(m % 60) }) : t("time.h", { h: m / 60 });
};
const timed = (events) => events.filter((e) => !e.allDay);
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const evKey = (e) => `${e.start}|${e.title}`;
const hours = (d) => d.getHours() + d.getMinutes() / 60;

// What the island says: the event under way (time left), else the next one today (time to it).
function focus(events, now) {
  const list = timed(events);
  const cur = list.find((e) => new Date(e.start) <= now && now < new Date(e.end));
  if (cur) return { e: cur, word: t("focus.left"), ms: new Date(cur.end) - now, live: true };
  const next = list.find((e) => new Date(e.start) > now);
  return next ? { e: next, word: t("focus.in"), ms: new Date(next.start) - now, live: false } : null;
}

// The work day set in the settings, in minutes since midnight.
const workDay = (cfg) => workHours(cfg?.hours?.start, cfg?.hours?.end) ?? workHours(WORK_DAY.start, WORK_DAY.end);
const minutesNow = (d) => d.getHours() * 60 + d.getMinutes();

// The frieze spans the work day in whole hours, wider when an event starts earlier or ends later.
function range(events, work) {
  const list = timed(events);
  const from = Math.min(Math.floor(work.start / 60), ...list.map((e) => Math.floor(hours(new Date(e.start)))));
  const to = Math.max(Math.ceil(work.end / 60), ...list.map((e) => { const d = new Date(e.end); return d.getDate() !== new Date(e.start).getDate() ? 24 : Math.ceil(hours(d)); }));
  return { from, to };
}

const nextLine = (e) => { const d = new Date(e.start); return t("morning.nextLine", { day: fullDay(d), time: hhmm(d), title: e.title }); };
const fullDay = (d) => t("date.full", { day: names("date.fullDays", d.getDay()), date: d.getDate(), month: names("date.fullMonths", d.getMonth()) });
// Where an event takes place when it's not a link.
const place = (e) => (/^https?:/.test(e.location ?? "") ? "" : (e.location ?? "").split("\n")[0].trim());
const ALERT_MS = 15000;
// Typed work hours are saved after this pause.
const HOURS_PAUSE_MS = 600;

function alertText(kind, e, other, now) {
  const start = new Date(e.start), end = new Date(e.end), where = firstLink(e) ? t("alert.video") : place(e) ? ` · ${place(e)}` : "";
  if (kind === "overlap") {
    const ago = Math.floor((now - start) / MIN);
    return { title: t("alert.overrunTitle", { title: other.title }), body: t("alert.overrunBody", { time: hhmm(new Date(other.end)), title: e.title, started: ago > 0 ? t("alert.startedAgo", { n: ago }) : t("alert.startsNow") }) };
  }
  if (kind === "now") return { title: t("alert.starts", { title: e.title }), body: `${hhmm(start)} · ${span(end - start)}${where}` };
  return { title: t("alert.in", { title: e.title, time: kind === "1" ? t("time.min", { n: 1 }) : span(start - now) }), body: `${hhmm(start)} – ${hhmm(end)}${where}` };
}

// Sample days for the demo commands (no real data).
const at = (h, m) => { const d = new Date(); d.setHours(h, m, 0, 0); return d; };
const blank = () => ({ url: "", location: "", notes: "", calendar: t("demo.calendar") });
const ev = (title, h, m, mins, more) => ({ ...blank(), title, start: at(h, m).toISOString(), end: new Date(at(h, m).getTime() + mins * MIN).toISOString(), allDay: false, ...more });
const allDay = (title) => ({ ...blank(), title, start: at(0, 0).toISOString(), end: at(23, 59).toISOString(), allDay: true });
const VISIO = { url: "https://meet.google.com/abc-defg-hij" };
const day = (second = t("demo.review")) => [ev(t("demo.standup"), 10, 0, 30, VISIO), ev(second, 11, 30, 60, VISIO), ev(t("demo.workshop"), 14, 0, 90, { location: t("demo.room") }), ev(t("demo.client"), 17, 0, 45, VISIO)];
const sampleNext = () => {
  const d = new Date(at(10, 0).getTime() + 3 * 86400000);
  return { title: t("demo.standup"), start: d.toISOString(), end: new Date(d.getTime() + 30 * MIN).toISOString() };
};
const SAMPLES = [
  () => ({ now: at(14, 42), events: [allDay(t("demo.dayOff")), ...day()] }),
  () => ({ now: at(16, 52), events: day() }),
  () => ({ now: at(21, 29), events: day() }),
  () => ({ now: at(10, 5), events: [allDay(t("demo.dayOff"))] }),
  () => ({ now: at(10, 5), events: [] }),
  () => ({ now: at(10, 40), events: day(t("demo.reviewRetro")) }),
];

// The dialogs are windows, so they can be moved; without a key they open centered every time. Under
// them, a frameless window over the whole app dims it as a dialog's backdrop does (black at 35%)
// and closes them when pressed. Module state: every view shares it.
let modalId = null, backdropId = null, viewport = { width: 1440, height: 900 };

const MODAL_KEY = "calendar-day.modal";
// Bumped by the setup on every change: the island and the side block read the sources again.
const REV_KEY = "calendar-day.rev";
// What Volchan's Herd's "Mod settings" row says of this mod.
const SUMMARY_KEY = "calendar-day.summary";
const STATE_TOKEN = { success: "ansi2", failed: "ansi1", warning: "ansi3", refreshing: "working", none: "dim" };
const stateIcon = (th, state, size = 12) => svg(`state-icons/${state}.svg`).size(size).flex_none().text_color(th[STATE_TOKEN[state]]);

function openModal(width, height, p) {
  // The veil already up (this mod's, another's, or one a window just closed is handing over) carries over to the
  // new window: one veil the whole time, no flash between two windows.
  const prev = shared("ui.modal");
  const veil = prev?.backdrop && (prev.modal || (prev.until ?? 0) > Date.now()) ? prev.backdrop : null;
  const before = [modalId, shared(MODAL_KEY)?.modal, prev?.modal, props()?.overlay]; // props().overlay: the dialog it reopens from
  backdropId = veil ?? openOverlay({ mod: "calendar-day", kind: "window", frame: "none", width: 1, height: 1, at: { x: 0, y: 0 }, props: { backdrop: true } });
  modalId = openOverlay({ mod: "calendar-day", kind: "window", width, height, props: { ...p, backdropId } });
  for (const id of new Set(before)) if (id && id !== modalId && id !== backdropId) closeOverlay(id);
  if (prev?.key && prev.key !== MODAL_KEY) setShared(prev.key, null);
  setShared(MODAL_KEY, { modal: modalId, backdrop: backdropId });
  setShared("ui.modal", { key: MODAL_KEY, modal: modalId, backdrop: backdropId });
}

// A settings window (this mod's or another's) still on screen.
const modalOpen = () => { const u = shared("ui.modal"); return Boolean(u && shared(u.key)?.modal === u.modal); };

function closeModal(keepVeil = false) {
  // keepVeil: the next window (opened right after, by this mod or another) takes the veil over; unclaimed, it goes in 1.5 s.
  const kept = shared(MODAL_KEY) ?? {}, u = shared("ui.modal"), veil = keepVeil ? u?.backdrop ?? null : null;
  const current = u && (u.key === MODAL_KEY || u.backdrop === props()?.overlay);
  const ids = [modalId, backdropId, kept.modal, kept.backdrop, props()?.overlay, props()?.backdropId, ...(current ? [u.modal, u.backdrop] : [])];
  for (const id of new Set(ids)) if (id && id !== veil) closeOverlay(id);
  modalId = backdropId = null;
  if (kept.modal || kept.backdrop) setShared(MODAL_KEY, null);
  if (current) {
    if (u.key && u.key !== MODAL_KEY) setShared(u.key, null);
    setShared("ui.modal", veil ? { key: null, modal: null, backdrop: veil, until: Date.now() + 1500 } : null);
  }
}

export default class CalendarDay extends View {
  init(_props, cx) {
    if (!checking() && !props()?.setup) cx.spawn(async (cx) => { await loadStrings(); cx.notify(); });
    // A backdrop closes itself once it isn't the open dialog's any more (closed some other way, mod reloaded).
    if (props()?.backdrop) cx.timer.every(250, () => {
      // Kept while it is the veil of the open window, or for the moment a window hands it over to the next one.
      const u = shared("ui.modal"), id = props().overlay;
      if (u?.backdrop === id && (u.modal || (u.until ?? 0) > Date.now())) return;
      if (u?.backdrop === id) setShared("ui.modal", null);
      closeOverlay(id);
    });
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
    cx.timer.every(1000, (cx) => {
      if (shared(REV_KEY) !== this.rev) { this.rev = shared(REV_KEY); this.load(cx); }
      if (props()?.bar) this.publishSummary(); // the language can change at any time
      if (this.morningWaits && !modalOpen()) { this.morningWaits = false; this.tick(); }
    });
  }

  load(cx) {
    cx.spawn(async (cx) => {
      try {
        this.cfg = await readConfig();
        if (!this.cfg) {
          const first = await firstConfig(cx);
          this.cfg = first.cfg;
          // The island saves the first setup. With nothing to go on it shows "to set up" (clickable), Volchan's Herd lists it:
          // no window pops up on its own.
          if (props()?.bar && (first.migrated || window()?.visible !== false)) await writeConfig(first.cfg);
        }
        this.data = await readAll(this.cfg, cx);
        this.failed = false;
        if (props()?.bar) { this.tick(); this.publishSummary(); }
      } catch { this.failed = true; }
      cx.notify();
    });
  }

  // One line for Volchan's Herd's "Mod settings" row: sources, calendars shown, work hours. Written only when it changes.
  publishSummary() {
    const cfg = this.cfg, d = this.data;
    if (!cfg || !d || !t("setup.title")) return;
    const hidden = new Set(cfg.hidden);
    const shown = cfg.sources.filter((s) => s.enabled).reduce((n, s) => n + (d.sources?.[s.id]?.calendars ?? []).filter((c) => !hidden.has(`${s.id}|${c}`)).length, 0);
    const text = cfg.sources.length
      ? [t("setup.sources", { n: cfg.sources.length }), t("setup.shown", { n: shown }), t("summary.hours", { start: cfg.hours.start, end: cfg.hours.end })].join(" · ")
      : t("summary.none");
    if (shared(SUMMARY_KEY)?.text !== text) setShared(SUMMARY_KEY, { text, todo: !cfg.sources.length });
  }

  openSetup() {
    openModal(640, maxDialogH(), { setup: true });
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
    // Never over a settings window (adding the first calendar): it waits for that window to close.
    if (now.getHours() >= 5 && shared("calendar.morning") !== dayKey(now) && window()?.visible !== false) {
      if (modalOpen()) this.morningWaits = true;
      else { setShared("calendar.morning", dayKey(now)); this.morning(); }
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
    if (c === "morning-demo") return this.morning({ now: at(8, 48), events: [allDay(t("demo.remote")), allDay(t("demo.sprintEnd")), ...day()] });
    if (c === "morning-empty") return this.morning({ now: at(9, 10), events: [allDay(t("demo.dayOff"))], next: sampleNext() });
    if (c === "demo") { this.demo = ((this.demo ?? 0) + 1) % (SAMPLES.length + 1); return cx.notify(); }
    if (c !== "alerts") return;
    const now = new Date(), rel = (title, from, mins, more) => ev(title, now.getHours(), now.getMinutes() + from, mins, more);
    const demo = rel(t("demo.client"), 10, 45, VISIO), running = rel(t("demo.review"), -34, 60, VISIO);
    [["10", demo], ["1", demo], ["now", rel(t("demo.client"), 0, 45, VISIO)], ["now", rel(t("demo.workshop"), 0, 90, { location: t("demo.room") })], ["overlap", rel(t("demo.standup"), -4, 30, VISIO), running]]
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

  button(th, id, label, primary, onClick, { sm = false, icon = null } = {}) {
    return div().id(id).flex_none().h(sm ? 28 : 34).px(sm ? 10 : 14).flex().items_center().gap(6).rounded(sm ? 7 : 9).cursor_pointer().text_size(sm ? 12 : 13).font_semibold()
      .bg(primary ? th.accent : th.foreground + "12").text_color(primary ? th.accent_foreground ?? th.background : th.foreground)
      .hover((s) => s.opacity(0.88)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); })
      .when(Boolean(icon), (el) => el.child(svg(`mods/calendar-day/${icon}.svg`).size(14).flex_none()))
      .child(label);
  }

  iconButton(th, id, size, icon, name, tip, onClick) {
    return div().id(id).size(size).flex_none().rounded(8).flex().items_center().justify_center().text_color(th.muted).cursor_pointer().tooltip(tip)
      .hover((s) => s.bg(th.hover).text_color(th.foreground)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); })
      .child(svg(`mods/calendar-day/${name}.svg`).size(icon));
  }

  closeButton(th, id, size, icon, close) {
    return div().id(id).size(size).flex_none().rounded(8).flex().items_center().justify_center().text_color(th.muted).cursor_pointer()
      .hover((s) => s.bg(th.hover).text_color(th.foreground)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => close())
      .child(svg("mods/calendar-day/x.svg").size(icon));
  }

  renderAlert() {
    const th = theme(), { kind, e, other } = props().alert, close = () => closeOverlay(props().overlay);
    const link = firstLink(e), sm = { sm: true };
    const tone = kind === "overlap" ? th.ansi1 : kind === "1" ? th.ansi3 : th.accent;
    const { title, body } = alertText(kind, e, other, new Date(this.start));
    const join = (label) => this.button(th, "al-join", label, true, () => { openUrl(link); close(); }, sm);
    const snooze = () => { setShared("calendar.snooze", { key: evKey(e), at: Date.now() + 5 * MIN }); close(); };
    let actions = [];
    if (kind === "overlap") actions = [link ? join(t("alert.joinNext")) : null, this.button(th, "al-ignore", t("alert.ignore"), false, close, sm)];
    else if (kind === "now" && link) actions = [join(t("alert.join")), this.button(th, "al-snooze", t("alert.snooze"), false, snooze, sm)];
    else if (kind === "1" && link) actions = [join(t("alert.join"))];
    const shown = actions.filter(Boolean);
    const left = ["10", "1"].includes(kind) ? Math.max(0, 1 - (Date.now() - this.start) / ALERT_MS) : null;
    return h_flex().id("cal-alert").relative().size_full().pl(12).pr(10).py(11).gap(11).items_start().bg(th.popover).rounded(8).border_1()
      .border_color(kind === "10" || kind === "now" ? th.border : tone + "66").overflow_hidden()
      .child(div().size(28).flex_none().rounded(8).bg(tone + (tone === th.accent ? "26" : "1f")).flex().items_center().justify_center().child(svg("mods/calendar-day/calendar.svg").size(15).text_color(tone)))
      .child(v_flex().flex_1().min_w(0)
        .child(div().truncate().text_size(13).line_height("16px").font_semibold().text_color(th.foreground).child(title))
        .child(div().mt(2).text_size(12).line_height("17px").text_color(th.muted).when(kind === "overlap", (el) => el.whitespace_normal()).when(kind !== "overlap", (el) => el.truncate()).child(body))
        .when(shown.length > 0, (el) => el.child(h_flex().mt(8).gap(6).children(shown))))
      .child(this.closeButton(th, "al-close", 22, 13, close))
      .when(left !== null, (el) => el.child(div().absolute().top(0).left(0).h_full().w(Math.round(378 * left)).overflow_hidden()
        // overflow doesn't clip to a radius: the bar is the bottom border of a rounded box, so it follows the corners
        .child(div().absolute().top(0).left(0).w(378).h_full().rounded(7).border_b(2).border_color(tone))));
  }

  renderMorning() {
    const th = theme(), events = props().morning, close = () => closeModal(), now = new Date(props().now ?? Date.now());
    const list = timed(events).slice(0, 8), all = events.filter((e) => e.allDay);
    const f = focus(events, now), busy = list.reduce((n, e) => n + (new Date(e.end) - new Date(e.start)), 0);
    const line = (start, title, sub, subColor) => [
      v_flex().min_w(56).flex_none().whitespace_nowrap().children(start),
      v_flex().flex_1().min_w(0)
        .child(div().truncate().text_size(14).line_height("18px").font_semibold().text_color(th.foreground).child(title))
        .child(div().truncate().text_size(12).line_height("15px").text_color(subColor).child(sub))];
    const row = (e, i) => {
      const next = f?.e === e, link = firstLink(e), start = new Date(e.start), end = new Date(e.end), where = place(e);
      let sub = link ? t("morning.video") : where ? t("morning.placeNoVideo", { place: where }) : t("morning.noVideo");
      if (next) sub = `${f.live ? t("morning.live", { time: span(f.ms) }) : t("morning.next", { time: span(f.ms) })}${link ? t("alert.video") : where ? ` · ${where}` : ""}`;
      return h_flex().id(`mo-${i}`).h(52).flex_none().px(12).gap(14).items_center().rounded(10).border_1().border_color(next ? th.accent + "55" : "#00000000").when(next, (el) => el.bg(th.accent + "1f"))
        .children(line([
          div().font_family(MONO).text_size(13).line_height("17px").font_medium().text_color(th.foreground).child(hhmm(start)),
          div().text_size(12).line_height("15px").text_color(th.muted).child(span(end - start))], e.title, sub, next ? th.accent : th.muted))
        .when(Boolean(link), (el) => el.child(this.button(th, `mo-join-${i}`, t("alert.join"), next, () => { openUrl(link); close(); }, { sm: true, icon: "video" })));
    };
    const chip = (e, i) => div().id(`mo-ad-${i}`).flex_none().px(9).py(2).rounded_full().bg(i ? th.foreground + "12" : th.ansi10 + "1f").text_size(12).font_semibold().text_color(i ? th.muted : th.ansi10).child(e.title);
    const wholeDay = (e, i) => h_flex().id(`mo-ad-${i}`).h(52).flex_none().px(12).gap(14).items_center().rounded(10).border_1().border_color(th.ansi10 + "40").bg(th.ansi10 + "14")
      .children(line([div().text_size(12).line_height("15px").text_color(th.ansi10).child(t("morning.allDay"))], e.title, t("island.allDay"), th.muted));
    const count = list.length ? t("morning.count", { n: list.length, time: span(busy) }) : t("morning.none");
    return v_flex().id("cal-morning").size_full().p(20).bg(th.popover).text_color(th.foreground)
      .child(h_flex().id("mo-head").h(68).flex_none().mt(-20).mx(-20).pt(20).px(20).gap(8).items_start().cursor_grab().on_mouse_down("left", () => { this.headPress = true; })
        .child(v_flex().flex_1().min_w(0)
          .child(div().text_size(18).line_height("24px").font_bold().child(t("morning.title")))
          .child(div().truncate().text_size(12).line_height("18px").text_color(th.muted).child(`${fullDay(now)} · ${count}`)))
        .child(this.iconButton(th, "mo-setup", 28, 15, "settings", t("island.settings"), () => this.openSetup()))
        .child(this.closeButton(th, "mo-x", 28, 15, close)))
      .when(list.length > 0 && all.length > 0, (el) => el.child(h_flex().h(26).flex_none().mt(12).gap(8).items_center().overflow_hidden()
        .children(all.map(chip)).child(div().flex_none().text_size(12).text_color(th.muted).child(t("island.allDay")))))
      .when(list.length > 0, (el) => el.child(v_flex().id("mo-list").flex_1().min_h(0).mt(12).gap(6).overflow_y_scrollbar().children(list.map(row))))
      .when(list.length === 0, (el) => el
        .when(all.length > 0, (el) => el.child(v_flex().flex_none().mt(12).gap(6).children(all.map(wholeDay))))
        .child(v_flex().flex_1().min_h(0).pt(26).pb(10).gap(6).items_center()
          .child(svg("mods/calendar-day/calendar.svg").size(28).flex_none().text_color(th.dim))
          .child(div().text_size(14).line_height("20px").font_semibold().child(t("morning.nothingToday")))
          .when(Boolean(props().next), (el) => el.child(div().text_size(12).line_height("18px").text_color(th.muted).child(nextLine(props().next))))))
      .child(h_flex().h(34).flex_none().mt(16).gap(8).items_center()
        .child(h_flex().flex_1().gap(5).items_center().text_size(12).text_color(th.muted)
          .child(div().px(6).py(1).rounded(5).bg(th.foreground + "12").font_family(MONO).child(t("footer.esc"))).child(t("footer.toClose")))
        .when(Boolean(calendarApp(this.cfg)), (el) => el.child(this.button(th, "mo-cal", t("morning.openCalendar"), false, () => { calendarApp(this.cfg)?.(); close(); })))
        .child(this.button(th, "mo-close", t("close"), true, close)));
  }

  // The day as a gauge: a block per event (past dimmed, the one in focus coloured, later ones half accent),
  // a line for now. A day with only an all-day event fills the whole track.
  frise(key, th, events, now, h) {
    const w = this.fw[key] ?? 0, { from, to } = range(events, workDay(this.cfg)), list = timed(events), f = focus(events, now);
    const x = (d) => Math.max(0, Math.min(w, ((hours(d) - from) / (to - from)) * w));
    const tone = f?.live ? th.accent : f && f.ms <= 10 * MIN ? th.ansi3 : th.done;
    const blocks = w ? list.map((e) => {
      const s = new Date(e.start), end = new Date(e.end);
      const c = end <= now ? th.foreground + "38" : f?.e === e ? tone : th.accent + "73";
      return div().absolute().top(0).left(x(s)).w(Math.max(3, x(end) - x(s))).h(h).rounded(2).bg(c);
    }) : [];
    return div().id(`fr-${key}`).relative().w_full().h(h).flex_none().rounded(3).bg(th.foreground + "14")
      .on_size_change((size, cx) => { const v = Math.floor(size.width); if (v !== this.fw[key]) { this.fw[key] = v; cx.notify(); } })
      .when(events.some((e) => e.allDay), (el) => el.child(div().absolute().top(0).left(0).w_full().h(h).rounded(3).bg(th.ansi10 + "80")))
      .children(blocks)
      .when(w > 0 && hours(now) >= from && hours(now) <= to, (el) => el.child(div().absolute().top(-3).left(x(now) - 1).w(2).h(h + 6).rounded(1).bg(th.foreground)));
  }

  // The day under the island, on hover: frieze with hours, all-day events, the list.
  card(th, events, now) {
    const list = timed(events), f = focus(events, now), { from, to } = range(events, workDay(this.cfg)), w = this.fw.card ?? 0;
    const past = list.filter((e) => new Date(e.end) <= now).length;
    const marks = [];
    for (let hr = from; hr < to - 1; hr += 4) marks.push(hr);
    marks.push(to);
    const mark = (hr, i) => {
      const label = t("time.h", { h: hr }), el = div().absolute().top(0).child(label);
      if (i === 0) return el.left(0);
      if (i === marks.length - 1) return el.right(0);
      return el.left(((hr - from) / (to - from)) * w - label.length * 3.6);
    };
    const row = (e, i) => {
      const s = new Date(e.start), end = new Date(e.end), over = end <= now, live = f?.live && f.e === e;
      return h_flex().id(`cc-${i}`).h(32).flex_none().px(8).gap(10).items_center().rounded(8).cursor_pointer().text_size(13)
        .when(live, (el) => el.bg(th.accent + "1f")).hover((st) => st.bg(th.hover)).on_click(() => this.open(e))
        .child(div().w(40).flex_none().font_family(MONO).text_size(12).text_color(over ? th.dim : th.muted).child(hhmm(s)))
        .child(div().flex_1().min_w(0).truncate().text_color(over ? th.dim : th.foreground).when(over, (el) => el.line_through()).when(live, (el) => el.font_semibold()).child(e.title))
        .child(div().flex_none().text_size(12).text_color(live ? th.accent : over ? th.dim : th.muted).child(live ? t("focus.leftTime", { time: span(f.ms) }) : span(end - s)));
    };
    const all = events.filter((e) => e.allDay);
    return v_flex().mt(6).w(this.bw ?? 300).max_h(420).p(8).rounded(14).border_1().border_color(th.border).bg(th.popover).shadow_lg().text_color(th.foreground)
      .child(h_flex().h(30).flex_none().px(8).gap(8).items_center()
        .child(div().flex_none().text_size(13).font_semibold().child(t("island.today")))
        .child(div().flex_1().text_size(12).text_color(th.muted).child(dayLabel(now)))
        .when(past > 0, (el) => el.child(div().flex_none().text_size(12).text_color(th.muted).child(t("island.done", { n: past }))))
        .child(this.iconButton(th, "cc-setup", 22, 13, "settings", t("island.settings"), () => this.openSetup()).mr(-4)))
      .when(list.length > 0, (el) => el.child(v_flex().flex_none().px(8).pt(6).pb(4)
        .child(this.frise("card", th, events, now, 8))
        .child(div().relative().h(16).mt(6).w_full().font_family(MONO).text_size(12).text_color(th.dim).children(w ? marks.map(mark) : []))))
      .when(all.length > 0, (el) => el.child(h_flex().h(30).flex_none().px(8).gap(8).items_center().overflow_hidden()
        .children(all.map((e, i) => div().id(`cad-${i}`).flex_none().px(9).py(2).rounded_full().bg(th.ansi10 + "1f").text_size(12).font_semibold().text_color(th.ansi10).child(e.title)))
        .child(div().flex_none().text_size(12).text_color(th.muted).child(t("island.allDay")))))
      .child(v_flex().id("cc-list").flex_1().min_h(0).overflow_y_scrollbar()
        .children(list.length || all.length ? list.map(row) : [div().h(32).px(8).flex().items_center().text_size(12).text_color(th.muted).child(t("island.nothing"))]));
  }

  // props.bar: an island over the right column. The event under way or the next one, its labelled time, the frieze.
  bar(th) {
    const { events, now, next } = this.view(), d = this.demo ? { events } : this.data;
    const f = focus(events, now), soon = f && !f.live && f.ms <= 10 * MIN;
    let title, word = null, value = null, more = 0;
    if (d?.none) title = t("island.configure");
    else if (this.failed || d?.error) title = d?.error === t("err.denied") ? d.error : t("island.unavailable");
    else if (!d) title = t("island.reading");
    else if (f) { title = f.e.title; word = f.word; value = span(f.ms); }
    else {
      // A day off says so; the other all-day events are counted after it, all listed in the card on hover.
      const all = events.filter((e) => e.allDay);
      // Past the work day's end it is over; before, the meetings done or none at all.
      let rest = timed(events).length ? t("island.noMore") : t("island.nothing");
      if (minutesNow(now) >= workDay(this.cfg).end) rest = t("island.dayOver");
      title = all[0]?.title ?? rest;
      more = Math.max(0, all.length - 1);
    }
    if (!f && next && d && !d.error) value = `${names("date.days", new Date(next.start).getDay())} ${hhmm(new Date(next.start))}`;
    const ready = Boolean(d) && !d.error && !d.none, setup = !this.demo && (d?.none || this.failed || Boolean(d?.error));
    const island = v_flex().id("cal-bar").w_full().h(this.bh ?? 44).px(12).gap(6).justify_center().rounded(14).border_1().border_color(th.border).bg(islandFill(th.chrome))
      .when(ready && !shared("drag"), (el) => el.hover((s) => s.border_color(th.accent + "8c"))) // not a drop target: no highlight mid-drag
      .when(Boolean(f), (el) => el.cursor_pointer().on_click(() => this.open(f.e)))
      .when(setup, (el) => el.cursor_pointer().hover((s) => s.border_color(th.accent + "8c")).on_click(() => this.openSetup()))
      .child(h_flex().gap(10).items_center()
        .child(h_flex().flex_1().min_w(0).gap(6).items_baseline()
          .child(div().min_w(0).truncate().text_size(13).line_height("16px").font_semibold().text_color(th.foreground).child(title))
          .when(more > 0, (el) => el.child(div().flex_none().font_family(MONO).text_size(12).text_color(th.muted).child(`+${more}`))))
        .when(Boolean(value), (el) => el.child(h_flex().flex_none().gap(5).items_baseline()
          .when(Boolean(word), (el) => el.child(div().text_size(12).text_color(th.muted).child(word)))
          .child(div().font_family(MONO).text_size(13).line_height("16px").font_medium().text_color(soon ? th.ansi3 : f ? th.foreground : th.muted).child(value)))))
      .when(ready, (el) => el.child(this.frise("bar", th, events, now, 6)));
    if (!ready || shared("drag")) return island; // no day card mid-drag
    return div().size_full().on_size_change((size, cx) => { const h = Math.round(size.height), w = Math.round(size.width); if (h !== this.bh || w !== this.bw) { this.bh = h; this.bw = w; cx.notify(); } }).child(HoverCard.new("cal-card").w_full().anchor("top_right").open_delay(150).close_delay(250).trigger(island).content(this.card(th, events, now)));
  }

  renderDetails() {
    const th = theme(), e = props().event, close = () => closeModal();
    const start = new Date(e.start), end = new Date(e.end);
    const link = firstLink(e);
    const attendees = e.attendees ?? [];
    const mono = "JetBrainsMono Nerd Font";
    const field = (label, value) => h_flex().gap(12).items_start()
      .child(div().w(96).flex_none().pt(2).text_size(10.5).font_semibold().text_color(th.dim).child(label))
      .child(div().flex_1().min_w(0).child(value));
    const button = (id, label, primary, onClick) => div().id(id).h(30).px(14).flex().items_center().rounded(8).cursor_pointer().text_size(12.5).font_semibold()
      .bg(primary ? th.accent : th.foreground + "12").text_color(primary ? th.accent_foreground ?? th.background : th.foreground).hover((s) => s.opacity(0.88)).on_click(onClick).child(label);
    return v_flex().id("cal-details").size_full().min_h(0).bg(th.popover).text_color(th.foreground).text_size(12.5)
      .child(h_flex().id("cal-details-head").flex_none().px(16).pt(14).pb(8).items_center().gap(10).cursor_grab().on_mouse_down("left", () => { this.headPress = true; })
        .child(div().size(28).flex_none().rounded(8).bg(th.done + "26").flex().items_center().justify_center().child(svg("mods/calendar-day/calendar.svg").size(15).text_color(th.done)))
        .child(div().flex_1().min_w(0).truncate().text_size(14.5).font_semibold().tooltip(e.title).child(e.title))
        .child(div().id("x-close").flex_none().px(5).rounded(5).border_1().border_color(th.foreground + "24").cursor_pointer().font_family(mono).text_size(10.5).text_color(th.dim)
          .hover((s) => s.text_color(th.foreground)).tooltip(t("close")).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => close()).child("Esc")))
      .child(v_flex().id("cal-details-body").flex_1().min_h(0).px(16).pt(4).pb(10).gap(8).overflow_y_scrollbar()
        .child(field(t("details.when"), div().text_color(th.foreground)
          .child(e.allDay ? t("details.dayAllDay", { day: dayLabel(start) }) : h_flex().gap(6).child(div().font_family(mono).child(`${hhmm(start)} – ${hhmm(end)}`)).child(div().text_color(th.dim).child(dayLabel(start))))))
        .child(field(t("details.calendar"), div().text_color(th.muted).child(e.calendar ?? "")))
        .when(Boolean(e.location), (el) => el.child(field(t("details.place"), div().text_color(th.foreground).child(e.location))))
        .when(Boolean(e.organizer), (el) => el.child(field(t("details.organizer"), div().text_color(th.foreground).child(e.organizer))))
        .when(attendees.length > 0, (el) => el.child(field(t("details.attendees", { n: attendees.length }), v_flex().gap(2)
          .children(attendees.slice(0, 12).map((a) => h_flex().gap(8).h(18).items_center()
            .child(svg(`mods/calendar-day/${STATUS[a.status] ?? "minus"}.svg`).size(12).flex_none().text_color(a.status === 2 ? th.ansi2 : a.status === 3 ? th.ansi1 : th.dim))
            .child(div().flex_1().min_w(0).truncate().text_color(th.muted).child(a.name || "—"))))
          .when(attendees.length > 12, (el) => el.child(div().text_size(11).text_color(th.dim).child(t("details.more", { n: attendees.length - 12 })))))))
        .when(Boolean(e.notes), (el) => el.child(field(t("details.notes"), div().text_color(th.muted).line_height(1.5).child(e.notes.slice(0, 600))))))
      .child(h_flex().px(16).py(12).gap(8).justify_end().border_t(1).border_color(th.foreground + "14")
        .child(button("cal-close", t("close"), false, () => close()))
        .when(Boolean(link), (el) => el.child(button("cal-open-link", t("details.openMeeting"), true, () => { openUrl(link); close(); }))));
  }

  // The setup window (props.setup): sources, the calendars each one shows, work hours, alerts. Every change is saved at once.
  initSetup(cx) {
    this.keys = cx.focus_handle(); this.keys.focus();
    this.form = null; this.test = null; this.status = {};
    cx.spawn(async (cx) => {
      // The placeholders are texts: the inputs come once the strings are read (before cfg, which shows the form).
      await loadStrings();
      this.nameIn = InputState.new({ placeholder: t("form.nameHint") });
      this.urlIn = InputState.new({ placeholder: t("form.urlHint") });
      for (const input of [this.nameIn, this.urlIn]) {
        input.on("change", (_e, cx) => { if (this.test?.state !== "refreshing") this.test = null; cx.notify(); });
        input.on("submit", (_e, cx) => this.submitIcal(cx));
      }
      this.startIn = InputState.new({ placeholder: WORK_DAY.start });
      this.endIn = InputState.new({ placeholder: WORK_DAY.end });
      for (const input of [this.startIn, this.endIn]) {
        input.on("change", (_e, cx) => this.typedHours(cx));
        input.on("submit", (_e, cx) => this.saveHours(cx, true));
        input.on("blur", (_e, cx) => this.tidyHours(cx));
      }
      this.cfg = (await readConfig()) ?? (await firstConfig(cx)).cfg;
      this.startIn.set_value(this.cfg.hours.start);
      this.endIn.set_value(this.cfg.hours.end);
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
    const had = this.cfg.sources.some((s) => s.enabled);
    change(this.cfg);
    // The first calendar added: today's morning popup comes (once this window closes), even if one already showed.
    if (!had && this.cfg.sources.some((s) => s.enabled)) setShared("calendar.morning", null);
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        await writeConfig(this.cfg); this.saveError = null; setShared(REV_KEY, Date.now());
        this.appliedAt = Date.now();
        cx.timer.after(APPLIED_MS + 50, (cx) => cx.notify());
      } catch { this.saveError = t("setup.saveFailed"); }
      await this.refresh(cx);
    });
  }

  // Typed work hours are saved once both read and the end comes after the start, after a short pause (a half-typed
  // "1" reads as 01:00); a pair that still doesn't read then says why.
  typedHours(cx) {
    const h = this.cfg?.hours, gen = this.hoursGen = (this.hoursGen ?? 0) + 1;
    if (this.startIn.value() === h?.start && this.endIn.value() === h?.end) return;
    this.hoursMsg = null;
    cx.notify();
    cx.timer.after(HOURS_PAUSE_MS, (cx) => { if (gen === this.hoursGen) this.saveHours(cx); });
  }

  // Enter (tidy) writes both back as HH:MM at once.
  saveHours(cx, tidy = false) {
    if (!this.cfg) return;
    const start = this.startIn.value(), end = this.endIn.value(), m = workHours(start, end);
    if (!m) {
      const unreadable = minutesOf(start) === null || minutesOf(end) === null;
      this.hoursMsg = { state: "failed", text: unreadable ? t("setup.hoursUnreadable") : t("setup.hoursOrder") };
      return cx.notify();
    }
    const hhmmOf = (v) => `${two(Math.floor(v / 60))}:${two(v % 60)}`, hours = { start: hhmmOf(m.start), end: hhmmOf(m.end) };
    if (tidy) this.tidyHours(cx);
    if (hours.start === this.cfg.hours.start && hours.end === this.cfg.hours.end) return cx.notify();
    this.hoursMsg = { state: "success", text: t("setup.hoursSaved") };
    this.save(cx, (c) => { c.hours = hours; });
  }

  // Leaving a field writes a readable pair back as HH:MM.
  tidyHours(cx) {
    const m = workHours(this.startIn.value(), this.endIn.value());
    if (!m) return;
    const hhmmOf = (v) => `${two(Math.floor(v / 60))}:${two(v % 60)}`;
    if (this.startIn.value() !== hhmmOf(m.start)) this.startIn.set_value(hhmmOf(m.start));
    if (this.endIn.value() !== hhmmOf(m.end)) this.endIn.set_value(hhmmOf(m.end));
    cx.notify();
  }

  workHoursSection(k, th) {
    const msg = this.hoursMsg, bad = msg?.state === "failed";
    let color = th.dim;
    if (bad) color = th.ansi1;
    else if (msg) color = th.ansi2;
    return k.section(t("setup.sectionHours"), k.list(k.row("su-hours", {
      title: t("setup.sectionHours"), desc: msg?.text ?? t("setup.hoursSub"), descColor: color,
      controls: [
        k.field("su-hours-start", this.startIn, 72, { bad }).tooltip(t("setup.hoursStart")),
        div().flex_none().text_size(12.5).text_color(th.dim).child("–"),
        k.field("su-hours-end", this.endIn, 72, { bad }).tooltip(t("setup.hoursEnd")),
      ],
    })));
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
    if (!url) { this.test = { state: "failed", text: t("form.pasteAddress") }; return cx.notify(); }
    if (this.form.google && !GOOGLE_ICAL.test(httpUrl(url))) { this.test = { state: "failed", text: t("form.notGoogle") }; return cx.notify(); }
    const src = { id: editing?.id ?? `ical-${Date.now().toString(36)}`, type: "ical", enabled: true, name: this.nameIn.value().trim(), url, ...(this.form.google ? { google: true } : {}) };
    this.test = { state: "refreshing", text: t("form.reading") };
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await testIcal(src, cx);
        src.name ||= r.calendars[0];
        this.test = { state: "success", text: t("form.tested", { name: src.name, n: r.events.length }) };
        this.form = null; this.nameIn.set_value(""); this.urlIn.set_value("");
        this.save(cx, (c) => { c.sources = editing ? c.sources.map((s) => (s.id === src.id ? src : s)) : [...c.sources, src]; });
      } catch (e) {
        // Google's public address answers only once the calendar is made public.
        const unshared = this.form?.google && /\/public\/basic\.ics$/.test(httpUrl(url));
        this.test = { state: "failed", text: unshared ? t("form.notPublic") : e?.message || t("form.readFailed") };
        cx.notify();
      }
    });
  }

  // A source as a card list: its row (switch on the right, after edit and remove), then its calendars indented.
  sourceCard(k, th, src) {
    const st = this.status[src.id], icon = { macos: "calendar", ical: "link", outlook: "mail" }[src.type];
    const missing = src.type === "outlook" && this.outlook === false;
    let state = null, text;
    if (missing) { state = "warning"; text = outlookMissing(); }
    else if (!src.enabled) text = t("src.disabled");
    else if (st?.error) { state = "failed"; text = st.error; }
    else if (!st) { state = "refreshing"; text = t("src.reading"); }
    else { state = "success"; text = `${t("src.calendars", { n: st.calendars.length })} · ${t("src.eventsToday", { n: st.count })}`; }
    if (src.type === "ical") text = `${masked(src.url)} · ${text}`;
    const hidden = new Set(this.cfg.hidden), cals = src.enabled && !missing ? st?.calendars ?? [] : [];
    const setHidden = (cal, shown, cx) => this.save(cx, (c) => { c.hidden = c.hidden.filter((x) => x !== `${src.id}|${cal}`).concat(shown ? [] : [`${src.id}|${cal}`]); });
    const desc = h_flex().id(`su-src-desc-${src.id}`).gap(5).items_center().min_w(0).tooltip(text)
      .when(Boolean(state), (el) => el.child(k.mark(state, 11)))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5).line_height("16px").text_color(state === "failed" ? th.ansi1 : th.dim).child(text));
    const main = k.row(`su-src-${src.id}`, {
      title: src.type === "ical" ? src.name || typeName("ical") : typeName(src.type), desc,
      lead: k.icon(icon, 15, src.enabled && !missing ? th.accent : th.dim),
      controls: [
        src.type === "ical" ? k.iconButton(`su-edit-${src.id}`, "pencil", t("src.edit"), (cx) => this.editIcal(src, cx)) : null,
        k.iconButton(`su-del-${src.id}`, "trash", t("src.remove"), (cx) => this.save(cx, (c) => {
          c.sources = c.sources.filter((s) => s.id !== src.id);
          c.hidden = c.hidden.filter((x) => !x.startsWith(`${src.id}|`));
        })),
        k.toggle(`su-on-${src.id}`, src.enabled && !missing, (v, cx) => this.save(cx, (c) => { c.sources.find((s) => s.id === src.id).enabled = v; }), !missing),
      ],
    });
    return k.list(main, ...cals.map((cal, i) => {
      const on = !hidden.has(`${src.id}|${cal}`);
      return k.sub(k.row(`su-cal-${src.id}-${i}`, { title: cal, titleColor: on ? th.foreground : th.muted, indent: true,
        controls: [k.toggle(`su-cal-on-${src.id}-${i}`, on, (v, cx) => setHidden(cal, v, cx))] }));
    }));
  }

  icalForm(k, th) {
    const editing = this.cfg.sources.find((s) => s.id === this.form.id), busy = this.test?.state === "refreshing";
    const field = (id, label, input) => h_flex().gap(10).items_center()
      .child(div().w(70).flex_none().text_size(12).text_color(th.muted).child(label))
      .child(div().id(id).flex_1().min_w(0).h(30).px(10).flex().items_center().rounded(7).bg(th.foreground + "0d").border_1().border_color(th.foreground + "24")
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).child(Input.new(input).flex_1().text_size(12.5).text_color(th.foreground)));
    return v_flex().id("su-form").flex_none().p(12).gap(8).rounded(10).border_1().border_color(th.accent + "55").bg(th.accent + "0f")
      .child(div().text_size(13).font_semibold().child(editing ? t("form.editTitle", { name: editing.name || typeName("ical") }) : this.form.google ? t("form.newGoogle") : t("form.newIcal")))
      .when(this.form.google, (el) => el.child(h_flex().pl(80).gap(10).items_center()
        .child(k.button("su-google-open", t("form.openGoogle"), () => openUrl(GOOGLE_SETTINGS), { sm: true, icon: "link" }))
        .child(div().flex_1().min_w(0).text_size(11.5).line_height("16px").whitespace_normal().text_color(th.muted)
          .child(t("form.googleSteps")))))
      .child(field("su-name", t("form.name"), this.nameIn))
      .child(field("su-url", t("form.address"), this.urlIn))
      .when(Boolean(editing), (el) => el.child(div().pl(80).text_size(11.5).text_color(th.muted).child(t("form.current", { address: masked(editing.url) }))))
      .when(!this.form.google, (el) => el.child(div().pl(80).text_size(11.5).line_height("16px").whitespace_normal().text_color(th.muted)
        .child(t("form.outlookSteps"))))
      .child(h_flex().gap(8).items_center()
        .child(h_flex().flex_1().min_w(0).gap(6).items_center()
          .when(Boolean(this.test), (el) => el.child(k.mark(this.test.state)).child(div().id("su-test-msg").flex_1().min_w(0).truncate().text_size(11.5)
            .text_color(this.test.state === "failed" ? th.ansi1 : th.muted).tooltip(this.test.text).child(this.test.text))))
        .child(k.button("su-cancel", t("form.cancel"), (cx) => { this.form = null; this.test = null; cx.notify(); }, { sm: true }))
        .child(k.button("su-test", editing ? t("form.testSave") : t("form.testAdd"), (cx) => this.submitIcal(cx), { sm: true, kind: "primary", busy })));
  }

  renderSetup(th) {
    const close = () => closeModal(), cfg = this.cfg, os = platform();
    const k = dialogKit(th, { close, press: () => { this.headPress = true; }, esc: t("footer.esc"), toClose: t("footer.toClose"), closeTip: t("close") });
    const frame = (header, body) => k.frame("cal-setup", { header, body, foot: k.footer(), fixed: true });
    if (!cfg) return frame(k.head({ title: t("setup.title"), state: t("setup.readingSources"), tone: th.dim, stateMark: "refreshing" }), []);
    const shown = cfg.sources.filter((s) => s.enabled).reduce((n, s) => n + (this.status[s.id]?.calendars ?? []).filter((c) => !cfg.hidden.includes(`${s.id}|${c}`)).length, 0);
    const has = (type) => cfg.sources.some((s) => s.type === type);
    const add = [
      os === "macos" && !has("macos") && k.button("su-add-mac", typeName("macos"), (cx) => this.save(cx, (c) => { c.sources.push({ id: "macos", type: "macos", enabled: true }); }), { sm: true, icon: "plus" }),
      k.button("su-add-google", t("setup.googleCalendar"), (cx) => this.editIcal(null, cx, true), { sm: true, icon: "plus" }),
      k.button("su-add-ical", typeName("ical"), (cx) => this.editIcal(null, cx), { sm: true, icon: "plus" }),
      os === "windows" && !has("outlook") && k.button("su-add-outlook", typeName("outlook"), (cx) => {
        if (this.outlook) this.save(cx, (c) => { c.sources.push({ id: "outlook", type: "outlook", enabled: true }); });
      }, { sm: true, icon: "plus", off: this.outlook === false, why: outlookMissing() }),
    ].filter(Boolean);
    const alerts = cfg.alerts, soundOff = settings()?.sounds?.enabled === false;
    const set = (fn) => (v, cx) => this.save(cx, (c) => fn(c.alerts, v));
    const alertRow = (id, title, desc, on, onChange, { indent = false, enabled = true } = {}) =>
      k.row(id, { title, desc, indent, off: !enabled, controls: [k.toggle(`${id}-sw`, on && enabled, onChange, enabled)] });

    let head = { state: `${t("setup.sources", { n: cfg.sources.length })} · ${t("setup.shown", { n: shown })}`, tone: th.muted, stateMark: null };
    if (this.reading && !Object.keys(this.status).length) head = { state: t("setup.readingSources"), tone: th.dim, stateMark: "refreshing" };
    else if (!this.saveError && Date.now() - (this.appliedAt ?? 0) < APPLIED_MS) head = { state: t("setup.hoursSaved"), tone: th.ansi2, stateMark: "success" };

    return frame(k.head({ title: t("setup.title"), ...head }), [
      this.saveError ? k.message(th.ansi1, "failed", this.saveError) : null,
      k.section(t("setup.sectionSources"),
        cfg.sources.map((s) => this.sourceCard(k, th, s)),
        cfg.sources.length ? null : k.help(t("setup.noSource"), th.muted),
        this.form ? this.icalForm(k, th) : h_flex().flex_none().gap(8).flex_wrap().children(add),
        !this.form && this.test?.state === "success" ? h_flex().gap(6).items_center().child(k.mark("success")).child(k.help(this.test.text, th.muted)) : null),
      this.workHoursSection(k, th),
      k.section(t("setup.sectionAlerts"), k.list(
        alertRow("su-alerts", t("setup.alerts"), t("setup.alertsSub"), alerts.enabled, set((a, v) => { a.enabled = v; })),
        ...KINDS().map(([key, label, sub]) => k.sub(alertRow(`su-kind-${key}`, label, sub ?? null, alerts.kinds[key], set((a, v) => { a.kinds[key] = v; }), { indent: true, enabled: alerts.enabled }))),
        alertRow("su-sound", t("setup.sound"), soundOff ? t("setup.soundOff") : t("setup.soundSub"), alerts.sound, set((a, v) => { a.sound = v; }), { enabled: alerts.enabled && !soundOff }))),
    ]);
  }

  render() {
    if (props()?.backdrop) return div().id("cal-backdrop").size_full().bg("#00000059").on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); closeModal(); });
    if (props()?.event) return this.modal(this.renderDetails());
    if (props()?.alert) return this.renderAlert();
    if (props()?.morning) return this.modal(this.renderMorning());
    if (props()?.setup) return this.modal(this.renderSetup(theme()));
    try { viewport = this.vp = globalThis.window.viewport_size(); } catch {} // measured only while rendering; modals and alerts place themselves with it
    if (props()?.bar) return this.bar(theme());
    const th = theme();
    const now = new Date();
    const d = this.data;
    const upcoming = (d?.events ?? []).filter((e) => e.allDay || new Date(e.end) > now);
    const past = (d?.events ?? []).length - upcoming.length;
    const firstNext = (d?.events ?? []).findIndex((e) => !e.allDay && new Date(e.end) > now);
    const row = (e, i) => {
      const live = !e.allDay && new Date(e.start) <= now && now < new Date(e.end);
      const over = !e.allDay && new Date(e.end) <= now;
      return h_flex().id(`cal-ev-${i}`).gap(8).items_center().min_h(24).px(6).rounded(6).flex_none().cursor_pointer()
        .when(live, (el) => el.bg(th.raised)).hover((s) => s.bg(th.hover)).on_click(() => this.open(e))
        .child(div().w(44).flex_none().font_family("JetBrainsMono Nerd Font").text_size(11.5).text_color(live || (!over && i === firstNext) ? th.accent : th.dim).child(e.allDay ? t("island.allDayShort") : hhmm(new Date(e.start))))
        .child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(over ? th.dim : th.foreground).when(over, (el) => el.line_through()).child(e.title));
    };
    let body;
    if (d?.none) body = [div().id("cal-configure").text_size(11.5).text_color(th.accent).cursor_pointer().on_click(() => this.openSetup()).child(t("island.noSourceConfigure"))];
    else if (this.failed || d?.error) body = [div().text_size(11.5).text_color(th.ansi1).child(d?.error === t("err.denied") ? d.error : t("island.unavailable"))];
    else if (!d) body = [div().text_size(11.5).text_color(th.dim).child(t("island.reading"))];
    else if (!d.events?.length) body = [div().text_size(11.5).text_color(th.dim).child(t("island.noEvent"))];
    else body = d.events.map(row);
    const date = dayLabel(now);
    return v_flex().size_full().rounded(13).overflow_hidden().bg(islandFill(th.chrome)).px(10).py(10).gap(6).text_color(th.foreground).on_mouse_move((e) => dragOver("calendar", e))
      .child(h_flex().px(6).items_center().justify_between().cursor_grab().on_mouse_down("left", (e) => dragPress("calendar", t("island.today"), e))
        .child(div().text_size(13).font_bold().text_color(th.foreground).child(t("island.today")))
        .child(h_flex().gap(4).items_center()
          .child(div().text_size(11).text_color(th.dim).tooltip(date).child(past > 0 ? t("island.done", { n: past }) : date))
          .child(this.iconButton(th, "cal-setup", 20, 12, "settings", t("island.settings"), () => this.openSetup()).mr(-4))))
      .child(v_flex().id("cal-list").flex_1().min_h(0).gap(2).overflow_y_scrollbar().children(body));
  }
}
