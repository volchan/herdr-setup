import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { shared, exec, appHome, theme, props, openOverlay, closeOverlay, checking, layout, readTextFile, window } from "herdr";

// The islands' fill at the opacity set in islands-workspace-chrome/settings.json, like the islands mods.
const islandFill = (c) => {
  const o = seeThroughOpacity() ?? shared("islands.opacity");
  if (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  return c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0");
};

function seeThroughOpacity() {
  const s = shared("backgrounds.seeThrough");
  if (!s || typeof s !== "object" || s.layout !== shared("layout")) return null;
  const root = layout();
  if (!root || typeof root.background !== "object" || typeof root.background?.image !== "string") return null;
  const o = Number(s.opacity);
  return Number.isFinite(o) && o < 1 ? Math.max(0, o) : null;
}


// Today's events from the macOS Calendar, read by data/calendar/today (EventKit).
// mods/calendar-day/config.json {"calendars": [...]} limits the calendars shown; without it, all of them.
// A click on an event opens its details.
let CALENDARS = null;
const DAYS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const STATUS = { 2: ["check", "accepté"], 3: ["x", "refusé"], 4: ["circle-help", "peut-être"] };
const two = (v) => String(v).padStart(2, "0");
const hhmm = (d) => `${two(d.getHours())}:${two(d.getMinutes())}`;
const dayLabel = (d) => `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;

// The same event often appears twice (an invitation and its copy); keep one.
function parse(stdout) {
  const raw = JSON.parse(stdout);
  if (raw.error) return { error: raw.error, events: [] };
  const seen = new Set(), events = [];
  for (const e of raw.events ?? []) {
    if (CALENDARS && !CALENDARS.has(e.calendar)) continue;
    const key = `${e.title}|${e.start}|${e.end}|${e.allDay}`;
    if (seen.has(key)) continue;
    seen.add(key);
    events.push({ ...e, title: e.title || "(sans titre)" });
  }
  return { error: null, events };
}

// A video-call link, wherever the invitation put it.
const MEETING = /https?:\/\/(?:meet\.google\.com|[\w.-]*zoom\.us|teams\.microsoft\.com|[\w.-]*webex\.com)\/[^\s<>")]+/i;
const firstLink = (e) => MEETING.exec(`${e.url} ${e.location} ${e.notes}`)?.[0] ?? (/^https?:/.test(e.url) ? e.url : null);

export default class CalendarDay extends View {
  init(_props, cx) {
    this.data = null;
    this.failed = false;
    if (props()?.event || checking()) return;
    if (window()?.platform && window().platform !== "macos") { this.unsupported = true; return; }
    this.load(cx);
    cx.timer.every(60000, (cx) => this.load(cx));
  }

  load(cx) {
    cx.spawn(async (cx) => {
      try {
        try { const c = JSON.parse(await readTextFile(`${appHome()}/mods/calendar-day/config.json`)).calendars; CALENDARS = c?.length ? new Set(c) : null; } catch { CALENDARS = null; }
        // through herdr-core: macOS grants Calendar access to it, not to the window app
        const r = await exec("hc", ["exec", `${appHome()}/data/calendar/today`]);
        this.data = parse(r.stdout);
        this.failed = false;
      } catch { this.failed = true; }
      cx.notify();
    });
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
    openOverlay({ mod: "calendar-day", kind: "dialog", width: 480, height: this.detailsHeight(e), props: { event: e } });
  }

  renderDetails() {
    const t = theme(), e = props().event, close = () => closeOverlay(props().overlay);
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
      .child(h_flex().px(16).pt(14).items_center().gap(10)
        .child(div().size(28).flex_none().rounded(8).bg(t.done + "26").flex().items_center().justify_center().child(svg("mods/calendar-day/calendar.svg").size(15).text_color(t.done)))
        .child(div().flex_1().min_w(0).truncate().text_size(14.5).font_semibold().tooltip(e.title).child(e.title))
        .child(div().id("x-close").flex_none().px(5).rounded(5).border_1().border_color(t.foreground + "24").cursor_pointer().font_family(mono).text_size(10.5).text_color(t.dim)
          .hover((s) => s.text_color(t.foreground)).tooltip("Fermer").on_click(() => close()).child("Esc")))
      .child(v_flex().id("cal-details-body").flex_1().min_h(0).px(16).pt(12).pb(10).gap(8).overflow_y_scrollbar()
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
        .when(Boolean(link), (el) => el.child(button("cal-open-link", "Ouvrir la réunion", true, () => { exec("open", [link]); close(); }))));
  }

  render() {
    if (props()?.event) return this.renderDetails();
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
    if (this.unsupported) body = [div().text_size(11.5).text_color(t.dim).child("Calendrier macOS uniquement")];
    else if (this.failed || d?.error) body = [div().text_size(11.5).text_color(t.ansi1).child(d?.error === "denied" ? "Accès au calendrier refusé" : "Calendrier indisponible")];
    else if (!d) body = [div().text_size(11.5).text_color(t.dim).child("Lecture…")];
    else if (!d.events?.length) body = [div().text_size(11.5).text_color(t.dim).child("Aucun événement")];
    else body = d.events.map(row);
    const date = dayLabel(now);
    return v_flex().size_full().rounded(13).overflow_hidden().bg(islandFill(t.chrome)).px(10).py(10).gap(6).text_color(t.foreground)
      .child(h_flex().px(6).items_center().justify_between()
        .child(div().text_size(13).font_bold().text_color(t.foreground).child("Aujourd'hui"))
        .child(div().text_size(11).text_color(t.dim).tooltip(date).child(past > 0 ? `${past} terminé${past > 1 ? "s" : ""}` : date)))
      .child(v_flex().id("cal-list").flex_1().min_h(0).gap(2).overflow_y_scrollbar().children(body));
  }
}
