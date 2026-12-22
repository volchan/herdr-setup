import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, theme, props, layout, run, appHome, openOverlay, closeOverlay, checking, window, shared, setShared } from "herdr";
import { t as tr, loadStrings } from "./i18n.js";

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp|avif)$/i;
const FITS = ["cover", "contain"];

const current = () => {
  const bg = layout()?.background;
  return bg && typeof bg === "object" && bg.image ? { image: bg.image, fit: bg.fit ?? "cover" } : null;
};

// The islands layout nests deeper than a host call takes (16 levels): it goes through the herdr-app CLI.
// layout.set saves the file, so runtime hides (a block hiding itself) are put back after, not saved.
async function apply(background) {
  const next = JSON.parse(JSON.stringify(layout())), hidden = [];
  next.background = background;
  const walk = (n) => { if (n.hidden) { hidden.push(n.id); delete n.hidden; } (n.children ?? []).forEach(walk); };
  walk(next);
  const r = await exec("herdr-app", ["do", "layout.set", JSON.stringify({ layout: next })], { timeout: 30000 });
  for (const id of hidden) run("layout.hide", { id });
  if (r.code !== 0) throw new Error(lastLine(r) || tr("error.saveFailed"));
}

const lastLine = (r) => (r.stderr || r.stdout || "").trim().split("\n").pop();

// Linux: zenity, else kdialog; 127 when neither is there. Cancel exits 1 everywhere: nothing happens.
const LINUX_PICKER = `if command -v zenity >/dev/null 2>&1; then exec zenity --file-selection --title="$1" --file-filter="Images | *.png *.jpg *.jpeg *.webp *.gif *.bmp *.avif"
elif command -v kdialog >/dev/null 2>&1; then exec kdialog --title "$1" --getopenfilename "$HOME" "Images (*.png *.jpg *.jpeg *.webp *.gif *.bmp *.avif)"
else exit 127; fi`;

function pickFile(title) {
  const os = window()?.platform, timeout = 300000;
  if (os === "windows") return exec("powershell", ["-NoProfile", "-Command", `Add-Type -AssemblyName System.Windows.Forms; $o = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true }; $d = New-Object System.Windows.Forms.OpenFileDialog -Property @{ Title = '${title.replace(/['’]/g, "$&$&")}'; Filter = 'Images|*.png;*.jpg;*.jpeg;*.webp;*.gif;*.bmp;*.avif' }; if ($d.ShowDialog($o) -eq 'OK') { $d.FileName }`], { timeout });
  if (os === "macos") return exec("osascript", ["-e", `POSIX path of (choose file of type {"public.image"} with prompt "${title.replace(/["\\]/g, "\\$&")}")`], { timeout });
  return exec("sh", ["-c", LINUX_PICKER, "sh", title], { timeout });
}

// Only wallpapers this dialog copied in may be deleted: a layout value like bg-x/../../file must not match.
const OWN = /^backgrounds\/bg-[a-z0-9]+\.[a-z0-9]+$/;

// The dialogs are windows, so they can be moved; without a key they open centered every time. Under
// them, a frameless window over the whole app dims it as a dialog's backdrop does (black at 35%)
// and closes them when pressed. Module state: every view shares it.
let modalId = null, backdropId = null, viewport = { width: 1440, height: 900 };

const MODAL_KEY = "background-settings.modal";

function openModal(width, height, p) {
  // The veil already up (this mod's, another's, or one a window just closed is handing over) carries over to the
  // new window: one veil the whole time, no flash between two windows.
  const prev = shared("ui.modal");
  const veil = prev?.backdrop && (prev.modal || (prev.until ?? 0) > Date.now()) ? prev.backdrop : null;
  const before = [modalId, shared(MODAL_KEY)?.modal, prev?.modal, props()?.overlay]; // props().overlay: the dialog it reopens from
  backdropId = veil ?? openOverlay({ mod: "background-settings", kind: "window", frame: "none", width: 1, height: 1, at: { x: 0, y: 0 }, props: { backdrop: true } });
  modalId = openOverlay({ mod: "background-settings", kind: "window", width, height, props: { ...p, backdropId } });
  for (const id of new Set(before)) if (id && id !== modalId && id !== backdropId) closeOverlay(id);
  if (prev?.key && prev.key !== MODAL_KEY) setShared(prev.key, null);
  setShared(MODAL_KEY, { modal: modalId, backdrop: backdropId });
  setShared("ui.modal", { key: MODAL_KEY, modal: modalId, backdrop: backdropId });
}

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

export default class BackgroundSettings extends View {
  problem = null;
  busy = false;

  init(_p, cx) {
    // A backdrop closes itself once it isn't the open dialog's any more (closed some other way, mod reloaded).
    if (props()?.backdrop) cx.timer.every(250, () => {
      // Kept while it is the veil of the open window, or for the moment a window hands it over to the next one.
      const u = shared("ui.modal"), id = props().overlay;
      if (u?.backdrop === id && (u.modal || (u.until ?? 0) > Date.now())) return;
      if (u?.backdrop === id) setShared("ui.modal", null);
      closeOverlay(id);
    });
    this.keys = cx.focus_handle();
    if (props()?.modal) this.keys.focus();
    if (props()?.modal && !checking()) cx.spawn(async (cx) => { await loadStrings(); cx.notify(); });
  }

  choose(cx) {
    cx.spawn(async (cx) => {
      try {
        const r = await pickFile(tr("title"));
        if (r.code === 127) throw new Error(tr("error.noPicker"));
        const src = r.code === 0 ? r.stdout.trim() : "";
        if (src) {
          if (!IMAGE_EXT.test(src)) throw new Error(tr("error.notImage"));
          this.busy = true; this.problem = null; cx.notify();
          const ext = src.split(".").pop().toLowerCase();
          const rel = `backgrounds/bg-${Date.now().toString(36)}.${ext}`;
          await exec("mkdir", ["-p", `${appHome()}/backgrounds`]);
          const c = await exec("hc", ["exec", "cp", "-f", src, `${appHome()}/${rel}`], { timeout: 60000 });
          if (c.code !== 0) throw new Error((c.stderr || tr("error.copyFailed")).trim().split("\n").pop());
          const old = current()?.image;
          await apply({ image: rel, fit: current()?.fit ?? "cover" });
          if (old && old !== rel && OWN.test(old)) exec("rm", ["-f", `${appHome()}/${old}`]);
        }
      } catch (e) { this.problem = String(e?.message ?? e); }
      this.busy = false;
      cx.notify();
    });
  }

  // A layout change, its error shown in the dialog.
  save(background, cx, after) {
    cx.spawn(async (cx) => {
      try { await apply(background); this.problem = null; after?.(); } catch (e) { this.problem = String(e?.message ?? e); }
      cx.notify();
    });
  }

  fit(fit, cx) {
    const c = current();
    if (c) this.save({ image: c.image, fit }, cx);
  }

  remove(cx) {
    const old = current()?.image;
    this.save("canvas", cx, () => { if (old && OWN.test(old)) exec("rm", ["-f", `${appHome()}/${old}`]); });
  }

  render() {
    if (props()?.backdrop) return div().id("bg-backdrop").size_full().bg("#00000059").on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); closeModal(); });
    // Opened as a dialog (the rail's button, mod.open): it measures the app and reopens itself as a window.
    if (!props()?.modal && !checking()) {
      try { viewport = globalThis.window.viewport_size(); } catch {}
      if (!this.reopened) { this.reopened = true; openModal(480, 300, { modal: true }); }
      return div();
    }
    const t = theme(), c = current(), close = () => closeModal();
    const button = (id, label, kind, onClick) => div().id(id).h(30).px(14).flex().items_center().justify_center().rounded(8).cursor_pointer().text_size(12.5).font_semibold()
      .bg(kind === "primary" ? t.accent : t.foreground + "12")
      .text_color(kind === "primary" ? t.accent_foreground ?? t.background : kind === "quiet" ? t.dim : t.foreground)
      .hover((s) => s.opacity(0.88)).on_click(onClick).child(label);
    const seg = (key) => {
      const on = c?.fit === key;
      return div().id(`bg-fit-${key}`).flex_1().h(26).flex().items_center().justify_center().rounded(6).text_size(12.5).font_semibold()
        .when(on, (el) => el.bg(t.accent + "26").text_color(t.foreground))
        .when(!on, (el) => el.text_color(t.dim).when(Boolean(c), (el) => el.cursor_pointer().hover((s) => s.text_color(t.foreground)).on_click((_e, cx) => this.fit(key, cx))))
        .child(tr(`fit.${key}`));
    };
    // Esc closes it, as it did a dialog. Only a press on the header moves the window: the header marks
    // its presses (children see them first), the root stops every other one.
    return v_flex().id("bg-settings").size_full().min_h(0).bg(t.popover ?? t.surface).text_color(t.foreground)
      .track_focus(this.keys).on_key_down((e, cx) => { if (e.key === "escape") { close(); cx.stop_propagation(); } })
      .on_mouse_down("left", (_e, cx) => { if (!this.headPress) cx.stop_propagation(); this.headPress = false; })
      .child(h_flex().id("bg-head").flex_none().px(16).pt(14).pb(12).items_center().gap(10).cursor_grab().on_mouse_down("left", () => { this.headPress = true; })
        .child(div().size(28).flex_none().rounded(8).bg(t.accent + "26").flex().items_center().justify_center().child(svg("mods/background-settings/image.svg").size(15).text_color(t.accent)))
        .child(div().flex_1().text_size(14.5).font_semibold().child(tr("title")))
        .child(div().id("x-close").flex_none().px(5).rounded(5).border_1().border_color(t.foreground + "24").cursor_pointer().font_family("JetBrainsMono Nerd Font").text_size(10.5).text_color(t.dim)
          .hover((s) => s.text_color(t.foreground)).tooltip(tr("close")).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => close()).child("Esc")))
      .child(h_flex().flex_1().min_h(0).px(16).pb(12).gap(14).items_start()
        .child(div().w(190).h(110).flex_none().rounded(10).overflow_hidden().border_1().border_color(t.foreground + "24").bg(t.canvas ?? t.background)
          .child(c ? image(c.image).size_full() : div().size_full().flex().items_center().justify_center().text_size(11.5).text_color(t.dim).child(tr("themeColor"))))
        .child(v_flex().flex_1().min_w(0).gap(8)
          .child(div().text_size(10.5).font_semibold().text_color(t.dim).child(tr("fit")))
          .child(h_flex().gap(4).p(3).rounded(8).bg(t.foreground + "0a").children(FITS.map(seg)))
          .child(button("bg-choose", this.busy ? tr("copying") : tr("choose"), "ghost", (_e, cx) => { if (!this.busy) this.choose(cx); }))
          .child(c ? button("bg-plain", tr("plain"), "quiet", (_e, cx) => this.remove(cx))
            : div().h(30).flex().items_center().justify_center().rounded(8).bg(t.accent + "1a").text_size(12.5).text_color(t.accent).child(tr("plain")))
          .when(Boolean(this.problem), (el) => el.child(div().text_size(11.5).text_color(t.ansi1).child(this.problem)))))
      .child(h_flex().px(16).py(12).gap(8).justify_end().border_t(1).border_color(t.foreground + "14")
        .child(button("bg-done", tr("done"), "primary", () => close())));
  }
}
