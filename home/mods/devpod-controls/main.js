import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, Input, InputState, ScrollHandle } from "gpui-base";
import { exec, theme, settings, props, home, openOverlay, closeOverlay, shared, setShared, notify, checking, window } from "herdr";
import { dragPress, dragOver } from "./drag.js";

// The islands' fill at the opacity set in islands-workspace-chrome/settings.json, like the islands mods.
const islandFill = (c) => {
  const o = shared("islands.opacity");
  if (typeof o !== "number" || o >= 1 || !/^#[0-9a-f]{6}$/i.test(c)) return c;
  return c + Math.round(Math.max(0, o) * 255).toString(16).padStart(2, "0");
};


// DevPod workspaces: stop, start, restart, rebuild, delete and create, from a card.
// Each operation runs in a background herdr-core terminal (`hc run --bg`): its output is the log,
// readable live, and its exit code is the result. A dialog never runs an operation itself (closing it
// would cancel the task): it posts a request in shared state, and the card, which stays, runs it.
const DEVPOD = "/Applications/DevPod.app/Contents/MacOS/devpod-cli";
const ICON = (n) => `mods/devpod-controls/${n}.svg`;
const UP = ["--ide", "none"];
const ACTIONS = {
  start: { argv: (r) => [DEVPOD, "up", r.id, ...UP], busy: "Starting…", done: "started" },
  stop: { argv: (r) => [DEVPOD, "stop", r.id], busy: "Stopping…", done: "stopped" },
  // ids come from `devpod list` ([a-z0-9-]): safe in a shell line
  restart: { argv: (r) => ["sh", "-c", `"${DEVPOD}" stop ${r.id} && "${DEVPOD}" up ${r.id} ${UP.join(" ")}`], busy: "Restarting…", done: "restarted" },
  rebuild: { argv: (r) => [DEVPOD, "up", r.id, "--recreate", ...UP], busy: "Rebuilding…", done: "rebuilt" },
  delete: { argv: (r) => [DEVPOD, "delete", r.id], busy: "Deleting…", done: "deleted" },
  create: { argv: (r) => [DEVPOD, "up", r.source, ...(r.name ? ["--id", r.name] : []), ...UP], busy: "Creating…", done: "created" },
};
const WORDS = {
  stop: ["Arrêter", "Le workspace DevPod s'arrête : les terminaux et agents de son space sont coupés."],
  restart: ["Redémarrer", "Un arrêt puis un démarrage. Ce qui tourne dedans est coupé."],
  rebuild: ["Reconstruire", "Le conteneur est recréé. Ce qui tourne dedans est coupé, et cela peut prendre plusieurs minutes."],
  delete: ["Supprimer", "Le workspace DevPod et son conteneur sont supprimés."],
};
const json = (text) => { const i = String(text).search(/[\[{]/); return JSON.parse(String(text).slice(i)); };
// A queue, not a slot: two clicks within the panel's 1 s tick both run.
const request = (r) => {
  const now = Date.now(), q = (shared("devpod.request")?.queue ?? []).filter((x) => now - x.n < 60000);
  setShared("devpod.request", { queue: [...q, { ...r, n: Math.max(now, (q.at(-1)?.n ?? 0) + 1) }] });
};
const keyOf = (r) => r.id ?? r.name ?? r.source?.split("/").pop()?.replace(/\.git$/, "") ?? "new";
function ask(action, id) {
  if (action === "start") { request({ action, id }); return; }
  openOverlay({ mod: "devpod-controls", kind: "dialog", width: 430, height: 176, props: { confirm: { action, id } } });
}
const openLogs = (key) => openOverlay({ mod: "devpod-controls", kind: "dialog", width: 680, height: 480, props: { logs: { key } } });
// What a row's menu offers; a workspace that is busy only has its logs.
const menuItems = ({ id, state, busy }) => [
  ["logs", "Logs", "logs", () => openLogs(id)],
  ...(busy ? [] : [
    state === "Running" ? ["stop", "Arrêter", "stop", () => ask("stop", id)] : ["start", "Démarrer", "play", () => ask("start", id)],
    ["restart", "Redémarrer", "restart", () => ask("restart", id)],
    ["rebuild", "Reconstruire", "rebuild", () => ask("rebuild", id)],
    ["delete", "Supprimer", "trash", () => ask("delete", id), true],
  ]),
];
const ANSI = /\x1b\[[0-9;?]*[ -\/]*[@-~]|\x1b\][^\x07]*\x07/g;

export default class DevpodControls extends View {
  init(_p, cx) {
    this.menu = props()?.menu ?? null;
    this.confirm = props()?.confirm ?? null;
    this.creating = props()?.create ?? null;
    this.logsFor = props()?.logs ?? null;
    this.problem = null;
    if (this.menu) return;
    if (this.confirm) { this.handle = cx.focus_handle(); this.handle.focus(); return; }
    if (this.logsFor) {
      this.handle = cx.focus_handle(); this.handle.focus();
      this.scroll = ScrollHandle.new(); this.lines = null; this.status = "";
      if (checking()) return;
      this.readLogs(cx);
      cx.timer.every(1000, (cx) => this.readLogs(cx));
      return;
    }
    if (this.creating) {
      this.handle = cx.focus_handle();
      this.mode = "github";
      this.repo = InputState.new({ placeholder: "owner/repo or a git URL" });
      this.folder = InputState.new({ placeholder: "/path/to/project" });
      this.name = InputState.new({ placeholder: "Name (optional)" });
      for (const s of [this.repo, this.folder, this.name]) s.on("submit", (_e, cx) => this.submitCreate(cx));
      this.repo.focus();
      return;
    }
    this.ws = null; this.failed = false; this.busy = new Map(); this.seen = shared("devpod.request")?.queue?.at(-1)?.n ?? 0;
    this.runs = { ...(shared("devpod.runs") ?? {}) };
    if (checking()) return;
    this.poll(cx);
    cx.timer.every(10000, (cx) => this.poll(cx));
    cx.timer.every(1000, (cx) => this.tick(cx));
  }

  // ── the card ──────────────────────────────────────────────────────────────────────
  poll(cx) {
    if (this.polling || window()?.visible === false) return; // a slow provider never stacks two polls
    this.polling = true;
    cx.spawn(async (cx) => {
      try {
        const l = await exec(DEVPOD, ["list", "--output", "json"]);
        const list = l.code === 0 ? json(l.stdout) : [];
        this.ws = await Promise.all(list.map(async (w) => {
          let state = "Unknown";
          try { state = json((await exec(DEVPOD, ["status", w.id, "--output", "json"])).stdout).state ?? state; } catch {}
          return { id: w.id, state };
        }));
        this.failed = l.code !== 0;
      } catch { this.failed = true; }
      this.polling = false;
      cx.notify();
    });
  }

  tick(cx) {
    for (const r of shared("devpod.request")?.queue ?? []) if (r.n > this.seen) { this.seen = r.n; this.execute(r, cx); }
  }

  execute(r, cx) {
    const spec = ACTIONS[r.action], key = keyOf(r);
    if (!spec || this.busy.has(key)) return;
    this.busy.set(key, spec.busy); cx.notify();
    cx.spawn(async (cx) => {
      try {
        const name = `dp-${key}`.toLowerCase().replace(/[^a-z0-9_-]/g, "-").slice(0, 24) + `-${Date.now().toString(36).slice(-4)}`;
        const started = await exec("hc", ["run", "--bg", "--json", "--name", name, "--cwd", home(), "sh", "-c", '"$@"; rc=$?; "$HOME/.config/herdr-app/bin/devpod-ssh-guard" --install; exit $rc', "_", ...spec.argv(r)]);
        if (started.code !== 0) throw new Error(started.stderr.trim() || "could not start");
        const term = json(started.stdout).address;
        const previous = this.runs[key]?.term;
        this.runs[key] = { term, action: r.action, at: Date.now() };
        setShared("devpod.runs", { ...this.runs });
        if (previous) exec("hc", ["rm", previous]).catch(() => {});
        let code = null;
        while (code === null) {
          await cx.sleep(1000);
          const g = await exec("hc", ["get", term, "--json"]);
          if (g.code !== 0) throw new Error("the log terminal is gone");
          const info = json(g.stdout);
          if (info.state === "finished") code = info.exit_code ?? 1;
        }
        if (code === 0) notify({ title: `DevPod ${key} ${spec.done}`, level: "info", timeout: 3500 });
        else notify({ title: `DevPod ${r.action} failed: ${key}`, body: `Exit ${code}. Open the logs (file icon) to see why.`, level: "error", timeout: 9000 });
      } catch (e) { notify({ title: `DevPod ${r.action} failed: ${key}`, body: String(e?.message ?? e).slice(0, 220), level: "error", timeout: 9000 }); }
      this.busy.delete(key);
      this.poll(cx);
    });
  }

  renderCard() {
    const t = theme();
    const color = (s) => (s === "Running" ? t.ansi2 : s === "Stopped" ? t.dim : s === "Busy" ? t.ansi3 : t.ansi1);
    const kebab = (w, busy) =>
      div().id(`dp-kebab-${w.id}`).size(22).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer().tooltip("Actions")
        .text_color(t.muted).hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_click(() => openOverlay({ mod: "devpod-controls", kind: "popup", width: 180, height: menuItems({ ...w, busy }).length * 28 + 10 + (busy ? 0 : 9), props: { menu: { id: w.id, state: w.state, busy: Boolean(busy) } } }))
        .child("⋯");
    const row = (w) => {
      const busy = this.busy.get(w.id);
      return h_flex().id(`dp-${w.id}`).h(28).flex_none().px(4).gap(6).items_center().rounded(6)
        .child(div().size(7).flex_none().rounded(4).bg(busy ? t.ansi3 : color(w.state)))
        .child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(w.state === "Running" || busy ? t.foreground : t.dim).tooltip(w.state).child(w.id))
        .when(!busy, (el) => el.child(div().flex_none().px(7).rounded_full().bg(t.foreground + "0d").text_size(11).text_color(t.muted).child((w.state ?? "unknown").toLowerCase())))
        .when(Boolean(busy), (el) => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).mx(1).flex_none().text_color(t.working).spin(900)).child(div().text_size(11).text_color(t.dim).child(busy)))
        .child(kebab(w, busy));
    };
    let body;
    if (this.failed) body = [div().px(6).text_size(11.5).text_color(t.ansi1).child("DevPod unavailable")];
    else if (!this.ws) body = [div().px(6).text_size(11.5).text_color(t.dim).child("Reading…")];
    else {
      // a workspace being created is not in `devpod list` yet: show it from its run
      const extra = [...this.busy.keys()].filter((k) => !this.ws.some((w) => w.id === k)).map((k) => ({ id: k, state: "Busy" }));
      const all = [...this.ws, ...extra];
      body = all.length === 0 ? [div().px(6).text_size(11.5).text_color(t.dim).child("No workspace")] : all.map(row);
    }
    return v_flex().size_full().rounded(13).overflow_hidden().bg(islandFill(t.chrome)).px(10).py(10).gap(6).text_color(t.foreground).on_mouse_move((e) => dragOver("devpod", e))
      .child(h_flex().px(6).items_center().justify_between().cursor_grab().on_mouse_down("left", (e) => dragPress("devpod", "DevPod", e))
        .child(div().text_size(13).font_bold().text_color(t.foreground).child("DevPod"))
        .child(div().id("dp-new").size(22).flex().items_center().justify_center().rounded(6).cursor_pointer().tooltip("Create a workspace")
          .text_color(t.muted).hover((s) => s.bg(t.hover).text_color(t.foreground))
          .on_click(() => openOverlay({ mod: "devpod-controls", kind: "dialog", width: 460, height: 360, props: { create: true } }))
          .child(svg(ICON("plus")).size(13))))
      .child(v_flex().id("dp-list").flex_1().min_h(0).gap(2).overflow_y_scrollbar().children(body));
  }

  // ── the actions menu (a popup) ────────────────────────────────────────────────────
  renderMenu() {
    const t = theme(), close = () => closeOverlay(props().overlay);
    const items = menuItems(this.menu).flatMap(([key, label, icon, act, danger]) => [
      ...(danger ? [div().h(1).mx(6).my(4).bg(t.foreground + "14")] : []),
      h_flex().id(`dp-menu-${key}`).h(28).px(10).gap(9).items_center().rounded(7).cursor_pointer().text_size(12.5)
        .text_color(danger ? t.ansi1 : t.foreground).hover((s) => s.bg(danger ? t.ansi1 + "1a" : t.accent + "26"))
        .on_click(() => { close(); act(); })
        .child(svg(ICON(icon)).size(14).flex_none().text_color(danger ? t.ansi1 : t.muted)).child(label)]);
    return v_flex().id("dp-menu").size_full().p(5).bg(t.popover ?? t.surface).text_color(t.foreground).children(items);
  }

  // ── the logs dialog ───────────────────────────────────────────────────────────────
  readLogs(cx) {
    const key = this.logsFor.key, run = shared("devpod.runs")?.[key];
    cx.spawn(async (cx) => {
      try {
        let text, status;
        if (run) {
          const [read, get] = await Promise.all([exec("hc", ["read", run.term]), exec("hc", ["get", run.term, "--json"])]);
          text = read.stdout;
          const info = get.code === 0 ? json(get.stdout) : null;
          status = !info ? "log terminal removed" : info.state === "finished" ? (info.exit_code === 0 ? "finished" : `failed (exit ${info.exit_code})`) : "running";
          status = `${run.action} · ${status}`;
        } else {
          // no operation of ours: what DevPod itself logged for this workspace
          const r = await exec(DEVPOD, ["logs", key]);
          text = r.stdout || r.stderr; status = "workspace logs";
        }
        const lines = text.replace(ANSI, "").split("\n").map((l) => l.replace(/\s+$/, ""));
        const kept = lines.slice(-400);
        // Compared on what is shown: past 400 lines the raw count always differs from the kept one.
        const grew = !this.lines || kept.length !== this.lines.length || kept[kept.length - 1] !== this.lines[this.lines.length - 1];
        this.lines = kept; this.status = status;
        if (grew) { cx.notify(); this.followTail = true; }
      } catch (e) { this.lines = [String(e?.message ?? e)]; this.status = "error"; cx.notify(); }
    });
  }

  renderLogs() {
    const t = theme(), key = this.logsFor.key, close = () => closeOverlay(props().overlay);
    const lines = this.lines ?? ["Reading…"];
    if (this.followTail && this.lines) { this.followTail = false; this.scroll.scroll_to_item(lines.length - 1); }
    return v_flex().id("dp-logs").size_full().min_h(0).p(16).gap(10).bg(t.popover ?? t.surface).text_color(t.foreground)
      .track_focus(this.handle).on_key_down((e, cx) => { if (e.key === "escape") { close(); cx.stop_propagation(); } })
      .child(h_flex().items_start().gap(10)
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(div().text_size(14).font_semibold().truncate().child(`Logs · ${key}`))
          .child(div().text_size(11.5).text_color(t.dim).child(this.status || "…")))
        .child(div().id("x-close").size(24).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer().text_color(t.dim).hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click(() => close()).child(svg("mods/pane/close.svg").size(13))))
      .child(v_flex().id("dp-logs-body").flex_1().min_h(0).p(10).rounded(8).bg(t.canvas ?? t.background).border_1().border_color(t.border)
        .overflow_y_scrollbar().track_scroll(this.scroll)
        .children(lines.map((l, i) => div().id(`dp-l-${i}`).flex_none().text_size(11.5).font_family(settings().font_family ?? "JetBrains Mono").text_color(t.muted).child(l === "" ? " " : l))));
  }

  // ── the other dialogs ─────────────────────────────────────────────────────────────
  renderConfirm() {
    const t = theme(), { action, id } = this.confirm, close = () => closeOverlay(props().overlay);
    const [verb, warning] = WORDS[action];
    const danger = action === "delete" || action === "stop";
    const tone = danger ? t.ansi1 : t.accent;
    return v_flex().id("dp-confirm").size_full().min_h(0).bg(t.popover ?? t.surface).text_color(t.foreground)
      .track_focus(this.handle).on_key_down((e, cx) => { if (e.key === "escape") { close(); cx.stop_propagation(); } })
      .child(h_flex().px(16).pt(14).items_center().gap(10)
        .child(div().size(28).flex_none().rounded(8).bg(tone + "26").flex().items_center().justify_center().child(svg(danger ? "mods/devpod-controls/alert.svg" : "mods/devpod-controls/info.svg").size(15).text_color(tone)))
        .child(div().flex_1().min_w(0).truncate().text_size(14.5).font_semibold().child(`${verb} ${id} ?`))
        .child(div().id("x-close").flex_none().px(5).rounded(5).border_1().border_color(t.foreground + "24").cursor_pointer().font_family("JetBrainsMono Nerd Font").text_size(10.5).text_color(t.dim)
          .hover((s) => s.text_color(t.foreground)).tooltip("Fermer").on_click(() => close()).child("Esc")))
      .child(div().flex_1().px(16).py(10).text_size(12.5).line_height(1.5).text_color(action === "delete" ? t.ansi1 : t.muted).child(warning))
      .child(h_flex().px(16).py(12).gap(8).justify_end().border_t(1).border_color(t.foreground + "14")
        .child(div().id("dp-cancel").h(30).px(14).flex().items_center().rounded(8).cursor_pointer().bg(t.foreground + "12").text_size(12.5).font_semibold()
          .hover((s) => s.opacity(0.85)).on_click(() => close()).child("Annuler"))
        .child(div().id("dp-go").h(30).px(14).flex().items_center().rounded(8).cursor_pointer().bg(tone).text_color(danger ? t.background : (t.accent_foreground ?? t.background))
          .text_size(12.5).font_semibold().hover((s) => s.opacity(0.88)).on_click(() => { request({ action, id }); close(); }).child(verb)));
  }

  // The source: "owner/repo" is read as a GitHub repository; a URL stays as typed; a folder is a path.
  source() {
    if (this.mode === "local") {
      const path = this.folder.value().trim();
      if (!path.startsWith("/")) throw new Error("Pick a folder or type its absolute path");
      return path.replace(/\/+$/, "");
    }
    const v = this.repo.value().trim();
    if (/^[\w.-]+\/[\w.-]+$/.test(v)) return `github.com/${v}`;
    if (/^(https?:\/\/|git@|ssh:\/\/|github\.com\/)\S+$/.test(v)) return v;
    throw new Error("Use owner/repo or a git URL");
  }

  submitCreate(cx) {
    try {
      const source = this.source(), name = this.name.value().trim();
      if (name && !/^[a-z0-9][a-z0-9-]*$/.test(name)) throw new Error("Name: lowercase letters, digits and dashes");
      request({ action: "create", source, name: name || null });
      closeOverlay(props().overlay);
    } catch (e) { this.problem = String(e?.message ?? e); cx.notify(); }
  }

  browse(cx) {
    cx.spawn(async (cx) => {
      try {
        const r = window()?.platform === "windows"
          ? await exec("powershell", ["-NoProfile", "-Command", "Add-Type -AssemblyName System.Windows.Forms; $o = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true }; $d = New-Object System.Windows.Forms.FolderBrowserDialog -Property @{ Description = 'Project folder for the DevPod workspace' }; if ($d.ShowDialog($o) -eq 'OK') { $d.SelectedPath }"], { timeout: 300000 })
          : await exec("osascript", ["-e", 'POSIX path of (choose folder with prompt "Project folder for the DevPod workspace")'], { timeout: 300000 });
        if (r.code === 0 && r.stdout.trim()) { this.folder.set_value(r.stdout.trim().replace(/\/+$/, "")); this.problem = null; }
      } catch {}
      cx.notify();
    });
  }

  renderCreate() {
    const t = theme(), close = () => closeOverlay(props().overlay);
    const field = (state) => div().h(32).px(10).flex().items_center().rounded(8).bg(t.canvas ?? t.background).border_1().border_color(t.input ?? t.border)
      .child(Input.new(state).flex_1().h_full().text_size(13).text_color(t.foreground));
    const radio = (mode, label) => {
      const on = this.mode === mode;
      return h_flex().id(`dp-radio-${mode}`).h(28).gap(8).items_center().cursor_pointer()
        .on_click((_e, cx) => { this.mode = mode; this.problem = null; (mode === "github" ? this.repo : this.folder).focus(); cx.notify(); })
        .child(div().size(16).flex_none().flex().items_center().justify_center().rounded(8).border_1().border_color(on ? t.accent : t.input ?? t.border)
          .child(on ? div().size(8).rounded(4).bg(t.accent) : div().size(8)))
        .child(div().text_size(12.5).text_color(on ? t.foreground : t.muted).font_medium().child(label));
    };
    return v_flex().id("dp-create").size_full().min_h(0).p(16).gap(8).bg(t.popover ?? t.surface).text_color(t.foreground)
      .track_focus(this.handle).on_key_down((e, cx) => { if (e.key === "escape") { close(); cx.stop_propagation(); } })
      .child(h_flex().items_start().gap(10)
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(div().text_size(14).font_semibold().child("New DevPod workspace"))
          .child(div().text_size(11.5).text_color(t.dim).child("Where the project comes from")))
        .child(div().id("x-close").size(24).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer().text_color(t.dim).hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click(() => close()).child(svg("mods/pane/close.svg").size(13))))
      .child(radio("github", "GitHub repository"))
      .when(this.mode === "github", (el) => el.child(field(this.repo)))
      .child(radio("local", "Local folder"))
      .when(this.mode === "local", (el) => el.child(h_flex().gap(8).items_center()
        .child(div().flex_1().min_w(0).child(field(this.folder)))
        .child(div().id("dp-browse").h(32).px(12).flex().items_center().flex_none().rounded(8).cursor_pointer().bg(t.raised).text_size(12.5)
          .hover((s) => s.bg(t.hover)).on_click((_e, cx) => this.browse(cx)).child("Browse…"))))
      .child(div().pt(4).text_size(10.5).font_semibold().text_color(t.dim).child("NAME"))
      .child(field(this.name))
      .child(div().h(16).text_size(11.5).text_color(t.ansi1).child(this.problem ?? ""))
      .child(h_flex().gap(8).justify_end()
        .child(div().id("dp-create-cancel").h(32).px(14).flex().items_center().rounded(8).cursor_pointer().bg(t.raised).text_size(12.5)
          .hover((s) => s.bg(t.hover)).on_click(() => close()).child("Cancel"))
        .child(div().id("dp-create-go").h(32).px(14).flex().items_center().rounded(8).cursor_pointer().bg(t.accent).text_color(t.accent_foreground ?? t.background)
          .text_size(12.5).font_medium().hover((s) => s.opacity(0.88)).on_click((_e, cx) => this.submitCreate(cx)).child("Create")));
  }

  render() {
    if (this.menu) return this.renderMenu();
    if (this.confirm) return this.renderConfirm();
    if (this.logsFor) return this.renderLogs();
    if (this.creating) return this.renderCreate();
    return this.renderCard();
  }
}
