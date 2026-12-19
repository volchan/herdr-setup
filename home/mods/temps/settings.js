// Settings dialog: every change is written to config.json at once and shared with the panel.
import { div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { theme, props, setShared, spaces } from "herdr";
import { CONFIG, setConfigLocal, loadConfig, saveConfig, hhmm, shiftTime, parseTime, dataOf, linkOf, modeOf, linkedTo, linkPlace, placeOf } from "./data.js";
import { icon, iconButton, segmented, dropdown, menuList } from "./ui.js";

const TIMES = ["refresh", "askToday"];

export const SETTINGS = {
  // One field per time, typed as 17:30, 17h30 or 1730: saved as soon as it's valid, tidied on blur or Enter.
  initSettings(cx) {
    this.focus = cx.focus_handle();
    this.times = {}; this.bad = {};
    for (const key of TIMES) {
      const f = InputState.new({ placeholder: "HH:MM", value: hhmm(CONFIG[key]) });
      f.on("change", (_e, cx) => {
        const v = parseTime(f.value());
        this.bad = { ...this.bad, [key]: !v && f.value().trim().length >= 4 };
        if (v && v !== CONFIG[key]) this.setConfig({ [key]: v }, cx); else cx.notify();
      });
      const tidy = (_e, cx) => { f.set_value(hhmm(CONFIG[key])); this.bad = { ...this.bad, [key]: false }; cx.notify(); };
      f.on("blur", tidy); f.on("submit", tidy);
      this.times[key] = f;
    }
    cx.spawn(async (cx) => { await loadConfig(); for (const key of TIMES) this.times[key].set_value(hhmm(CONFIG[key])); cx.notify(); });
    this.focus.focus();
  },

  setConfig(patch, cx) {
    const next = { ...CONFIG, ...patch };
    setConfigLocal(next); setShared("temps.config", { ...next, n: Date.now() }); cx.notify();
    cx.spawn(async (cx) => {
      try { await saveConfig(next); this.settingsError = null; } catch (e) { this.settingsError = `Réglages non enregistrés : ${e}`; }
      cx.notify();
    });
  },

  closeSettings() {
    if (this.linksChanged) setShared("temps.refresh", Date.now()); // new commits to read: the panel refreshes
    this.closeModal();
  },

  link(taskId, sp, cx) {
    this.linksChanged = true; this.openDrop = null;
    this.setConfig({ links: { ...CONFIG.links, [taskId]: { space: sp.id, name: sp.name, ...placeOf(sp) } } }, cx);
  },

  unlink(taskId, cx) {
    this.linksChanged = true;
    const { [taskId]: _gone, ...rest } = CONFIG.links ?? {};
    this.setConfig({ links: rest }, cx);
  },

  setMode(taskId, mode, cx) {
    if (modeOf(taskId) === mode) return;
    this.linksChanged = true;
    this.setConfig({ modes: { ...CONFIG.modes, [taskId]: mode } }, cx);
  },

  linkCard(t, p, projects) {
    const l = linkOf(p.taskId), auto = modeOf(p.taskId) === "auto";
    const chip = l && h_flex().id(`ln-${p.taskId}`).h(24).pl(8).pr(4).gap(4).items_center().rounded(6).bg(t.raised).text_size(11.5)
      .tooltip(`${l.machine ?? "ce Mac"} · ${linkPlace(l).folder || "dossier inconnu"}`)
      .child(div().child(spaces().find((x) => x.id === l.space)?.name ?? l.name))
      .when(Boolean(l.machine), (el) => el.child(div().text_size(10).text_color(t.dim).child(l.machine)))
      .child(iconButton(t, `rm-${p.taskId}`, "x", (_e, cx) => this.unlink(p.taskId, cx), { size: 16, iconSize: 11 }));
    const option = (sp) => {
      // A space can feed several projects: its commits then count for each of them.
      const owner = linkedTo(sp.id, p.taskId), ownerLabel = owner && (projects.find((x) => x.taskId === owner)?.label ?? "un autre projet");
      return h_flex().id(`sp-${p.taskId}-${sp.id}`).h(28).px(10).gap(8).items_center().rounded(6)
        .cursor_pointer().hover((s) => s.bg(t.surface)).on_click((_e, cx) => this.link(p.taskId, sp, cx))
        .when(Boolean(owner), (el) => el.tooltip(`Aussi lié à ${ownerLabel} : ses commits compteront pour les deux projets`))
        .child(div().flex_1().min_w(0).truncate().text_size(12.5).child(sp.name))
        .child(div().flex_none().text_size(10.5).text_color(t.dim).child(owner ? `aussi ${ownerLabel.split(" · ")[0]}` : sp.machine ?? "ce Mac"));
    };
    const trigger = h_flex().id(`add-${p.taskId}`).h(24).px(8).gap(4).items_center().rounded(6).border_1().border_color(t.border)
      .text_size(11.5).text_color(t.muted).cursor_pointer().hover((s) => s.bg(t.surface))
      .when(!l, (el) => el.child(icon("plus", 12, t.muted))).child(l ? "Changer" : "Lier un space");
    const picker = dropdown(this, `space-${p.taskId}`, trigger, menuList(t, 260).children(spaces().filter((sp) => sp.id !== l?.space).map(option)));
    const modes = segmented(t, `mode-${p.taskId}`, [["auto", "Automatique"], ["manual", "Manuelle"]], modeOf(p.taskId), (m, cx) => this.setMode(p.taskId, m, cx), { h: 22 });
    return v_flex().gap(8).p(10).rounded(9).border_1().border_color(t.border)
      .child(h_flex().gap(8).items_center().child(div().flex_1().min_w(0).truncate().text_size(12).font_semibold().child(p.label)).child(modes))
      .when(auto && !l, (el) => el.child(h_flex().gap(6).items_center().px(8).py(5).rounded(6).bg(t.blocked + "18").border_1().border_color(t.blocked + "50")
        .child(icon("triangle-alert", 13, t.blocked))
        .child(div().flex_1().min_w(0).whitespace_normal().text_size(11).text_color(t.blocked)
          .child("Saisie automatique sans space : aucun commentaire ne pourra être prérempli. Lie un space ou passe en saisie manuelle."))))
      .child(auto
        ? h_flex().gap(6).items_center().child(div().text_size(11).text_color(t.dim).child("Space :")).when(Boolean(chip), (el) => el.child(chip)).child(picker)
        : div().text_size(11).text_color(t.dim).child("Commentaire saisi à la main : aucun commit lu, aucun résumé généré."));
  },

  renderSettings() {
    const t = theme(), projects = (dataOf()?.tasks ?? []).filter((x) => x.kind === "project");
    const step = (key, name, minutes) => iconButton(t, `${key}-${name}`, name, (_e, cx) => {
      this.setConfig({ [key]: shiftTime(CONFIG[key], minutes) }, cx); this.times[key].set_value(hhmm(CONFIG[key]));
    }, { iconSize: 13, filled: true });
    const time = (key) => h_flex().gap(6).items_center()
      .child(step(key, "minus", -15))
      .child(div().id(`${key}-field`).w(72).h(28).px(8).flex().items_center().rounded(7).bg(t.canvas ?? t.background).cursor_text()
        .border_1().border_color(this.bad[key] ? t.blocked : t.input ?? t.border)
        .on_mouse_down("left", () => this.times[key].focus())
        .child(Input.new(this.times[key]).w_full().text_size(13.5).font_semibold().text_color(t.foreground)))
      .child(step(key, "plus", 15));
    const row = (title, sub, control) => h_flex().gap(12).items_center().py(10).border_b(1).border_color(t.border)
      .child(v_flex().flex_1().min_w(0).child(div().text_size(12.5).font_semibold().child(title)).child(div().whitespace_normal().text_size(11).text_color(t.dim).child(sub)))
      .child(control);
    const on = CONFIG.remind !== false;
    const toggle = div().id("remind").w(36).h(20).flex_none().rounded(10).p(2).cursor_pointer().bg(on ? t.accent : t.foreground + "1f")
      .on_click((_e, cx) => this.setConfig({ remind: !on }, cx))
      .child(div().size(16).rounded(8).bg(on ? t.accent_foreground ?? t.background : t.muted).when(on, (el) => el.ml(16)));
    const bad = Object.values(this.bad).some(Boolean);
    let note = "Tape l'heure ou utilise − / +. Enregistré automatiquement.";
    if (bad) note = "Heure attendue : 17:30, 17h30 ou 1730.";
    if (this.settingsError) note = this.settingsError;
    return v_flex().id("temps-settings").size_full().p(16).gap(4).overflow_y_scroll().text_size(13).text_color(t.foreground)
      .track_focus(this.focus).on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        if (this.openDrop) { this.openDrop = null; cx.notify(); } else this.closeSettings();
        cx.stop_propagation();
      })
      .child(h_flex().id("settings-head").flex_none().mt(-16).mx(-16).pt(16).px(16).items_center().gap(10).pb(6).cursor_grab().on_mouse_down("left", () => { this.headPress = true; })
        .child(div().size(28).flex_none().rounded(8).bg(t.accent + "26").flex().items_center().justify_center().child(svg("mods/temps/clock.svg").size(15).text_color(t.accent)))
        .child(div().flex_1().text_size(14.5).font_semibold().child("Réglages du temps"))
        .child(div().id("settings-close").flex_none().px(5).rounded(5).border_1().border_color(t.foreground + "24").cursor_pointer().font_family("JetBrainsMono Nerd Font").text_size(10.5).text_color(t.dim)
          .hover((s) => s.text_color(t.foreground)).tooltip("Fermer").on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => this.closeSettings()).child("Esc")))
      .child(row("Mise à jour automatique", "Chaque jour à cette heure, le panneau relit Atiméüs.", time("refresh")))
      .child(row("Demander la journée en cours", "Avant cette heure, aujourd'hui n'est pas compté comme à saisir.", time("askToday")))
      .child(row("Notification de rappel", "Après la mise à jour automatique, s'il reste des jours à saisir.", toggle))
      .child(v_flex().gap(8).pt(12)
        .child(div().text_size(12.5).font_semibold().child("Projets et spaces"))
        .child(div().whitespace_normal().text_size(11).text_color(t.dim)
          .child("Saisie automatique : les commits du space lié préremplissent le commentaire du projet et répartissent la journée. Saisie manuelle : rien n'est généré."))
        .children(projects.length ? projects.map((p) => this.linkCard(t, p, projects))
          : [div().text_size(11.5).text_color(t.dim).child("Aucun projet : actualise le panneau.")]))
      .child(div().pt(8).text_size(11).text_color(this.settingsError || bad ? t.blocked : t.dim).child(note));
  },
};
