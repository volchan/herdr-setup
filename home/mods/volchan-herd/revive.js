import { div } from "gpui-kit";
import { v_flex, h_flex, Switch, TextareaState, Textarea } from "gpui-base";
import { exec, theme, appHome, checking, shared, setShared, readTextFile, settings } from "herdr";
import { t } from "./i18n.js";
import { reviveText } from "./revive-fr.js";
import { SECTIONS } from "./herd.js";

// Volchan's Herd's Revive section: Revive (an external mod) driven through its CLI: its install check, its install,
// and the reboot messages.

// Revive (an external mod) is driven through its CLI, as its own dialog runs it (its lib/runtime.js engineRunner):
// its install check (doctor), install, and the reboot messages. Its last state is shared, so a reopened window shows it.
const REVIVE_KEY = "volchan-herd.revive";
// A message is saved this long after the last keystroke, as Revive's own page did.
export const REVIVE_SAVE_MS = 600;
// Revive's agents (its lib/core.js AGENTS): name, what Revive installs in it, the other keys Herdr may know it by.
const REVIVE_AGENTS = {
  claude: ["Claude Code", "hooks", ["claude-code"]], codex: ["Codex", "hooks"], pi: ["pi", "extension"], omp: ["omp", "extension", ["oh-my-pi"]],
  droid: ["Droid", "hooks", ["factory-droid"]], cursor: ["Cursor", "hooks", ["cursor-agent"]], copilot: ["Copilot CLI", "hooks", ["copilot-cli"]],
  agy: ["Antigravity CLI", "hooks", ["antigravity", "antigravity-cli"]], grok: ["Grok", "hooks"], muse: ["Muse", "plugin"], opencode: ["OpenCode", "plugin"],
};
// Herdr inside WSL runs exec() in the distro while appHome() names the Windows folder.
const inWsl = () => { try { return Boolean(settings()?.wsl); } catch { return false; } };
async function reviveRun(args) {
  let path = `${appHome()}/mods/revive/revive.mjs`, r;
  try {
    if (inWsl()) {
      const c = await exec("wslpath", ["-u", path]);
      path = c.stdout.trim();
      if (c.code !== 0 || !path.startsWith("/")) return { ok: false, error: c.stderr.trim() || t("rv.error.wsl") };
    }
    r = await exec("node", [path, ...args], { timeout: 60000 });
  } catch (e) { return { ok: false, error: t("rv.error.run", { error: e?.message ?? e }) }; }
  if (r.code !== 0) return { ok: false, error: reviveText((r.stderr || r.stdout).trim()) || t("rv.error.exit", { code: r.code }) };
  return { ok: true, out: r.stdout };
}
const parseOut = (r) => { if (!r?.ok) return null; try { return JSON.parse(r.out); } catch { return null; } };


// Mixed into VolchanHerd (main.js): `this` is the view.
export default {
  initRevive() {
    this.rv = checking() ? { version: "0.0.0", doctor: { claude: true, opencode: false, shell: { zsh: true } }, msgs: { pre: "", post: "", postOn: true, defaults: { pre: "", post: "" } } }
      : shared(REVIVE_KEY) ?? null;
    this.rvRevs = {}; this.rvChain = Promise.resolve(); this.rvQueued = 0; this.rvGen = 0; this.rvTyping = null;
    this.rvError = null; this.rvNote = null; this.rvBusy = false; this.rvAreas = {};
    for (const k of ["post", "pre"]) {
      const area = TextareaState.new({ value: this.rv?.msgs?.[k] ?? "" });
      area.set_auto_grow(2, 6);
      area.on("change", (_e, cx) => this.rvEdit(k, cx));
      area.on("focus", (_e, cx) => { this.rvTyping = k; cx.notify(); });
      area.on("blur", (_e, cx) => { if (this.rvTyping === k) this.rvTyping = null; cx.notify(); });
      this.rvAreas[k] = area;
    }
  },

  // Revive's version (its mod.json, which also says it is installed), its install check, its reboot messages.
  // A failed read keeps the last state and says so.
  loadRevive(cx, { messages = true } = {}) {
    if (this.remote || checking()) return;
    // One read at a time; asked meanwhile (an install just ended), one more read follows.
    if (this.rvLoading) { this.rvAgain = { messages: messages || Boolean(this.rvAgain?.messages) }; return; }
    this.rvLoading = true;
    // What is typed and not saved yet at the start stays, as does what is typed meanwhile; the read waits for the
    // saves already queued.
    const revs = { ...this.rvRevs }, dirty = ["pre", "post"].filter((k) => this.rvPending[k]);
    cx.spawn(async (cx) => {
      const raw = await readTextFile(`${appHome()}/mods/revive/mod.json`).catch(() => null);
      let version = null;
      if (raw !== null) try { version = String(JSON.parse(raw).version ?? ""); } catch { version = ""; }
      let msgs = null;
      if (version === null) this.rv = { version, doctor: null, msgs: null };
      else {
        const [d, m] = await Promise.all([reviveRun(["doctor"]), messages ? this.rvQueue(() => reviveRun(["messages"])) : null]);
        const doctor = parseOut(d);
        msgs = m ? parseOut(m) : null;
        this.rv = { version, doctor: doctor ?? this.rv?.doctor ?? null, msgs: this.rv?.msgs ?? null,
          failed: doctor ? null : d.error ?? t("rv.unreadable"), msgsFailed: !m || msgs ? null : m.error ?? t("rv.unreadable") };
      }
      if (msgs) this.rvApply(msgs, revs, dirty);
      this.rvLoading = false;
      this.rememberRevive();
      cx.notify();
      const again = this.rvAgain;
      this.rvAgain = null;
      if (again) this.loadRevive(cx, again);
    });
  },

  // Revive's messages as it answered, but a text typed since `revs` (or not saved yet, or `dirty` at the start) stays;
  // the text areas follow.
  rvApply(msgs, revs, dirty = []) {
    const typed = this.rv?.msgs;
    for (const k of ["pre", "post"]) if (typed && (dirty.includes(k) || this.rvPending[k] || (this.rvRevs[k] ?? 0) !== (revs[k] ?? 0))) msgs[k] = typed[k];
    this.rv = { ...this.rv, msgs };
    for (const k of ["pre", "post"]) if (this.rvAreas[k].value() !== msgs[k]) this.rvAreas[k].set_value(msgs[k]);
  },

  rememberRevive() {
    const { version, doctor, msgs } = this.rv ?? {};
    setShared(REVIVE_KEY, { version, doctor, msgs });
  },

  // What Revive set up and what it misses, as its own footer says it; null while unknown or when it isn't installed.
  reviveSetup() {
    const d = this.rv?.version != null ? this.rv.doctor : null;
    if (!d) return null;
    const agents = Object.keys(REVIVE_AGENTS).filter((k) => d[k] !== null && d[k] !== undefined);
    const shells = Object.entries(d.shell ?? {}).filter(([, on]) => on).map(([name]) => name);
    const missing = [...agents.filter((k) => !d[k]).map((k) => t(`rv.missing.${REVIVE_AGENTS[k][1]}`, { agent: REVIVE_AGENTS[k][0] })), ...(shells.length ? [] : [t("rv.missing.shell")])];
    const line = [t("rv.ready"), t("rv.agents", { n: agents.length }), ...shells, this.rv.msgs?.postOn ? t("rv.postOn") : null].filter(Boolean).join(" · ");
    return { agents, shells, missing, line };
  },

  // Revive's state in words, for its row, its section's header and its sidebar mark.
  reviveState() {
    const th = theme(), s = this.reviveSetup();
    if (this.rv?.version === null) return { absent: true, line: t("rv.absent"), state: t("rv.absent"), tone: th.dim, mark: null };
    if (s?.missing.length) return { s, todo: true, line: t("rv.incomplete", { missing: s.missing.join(", ") }), state: t("rv.state.incomplete"), tone: th.ansi3, mark: "warning" };
    if (s) return { s, line: s.line, state: t("rv.state.ready"), tone: th.ansi2, mark: "success" };
    if (this.rv?.failed) return { failed: true, line: t("rv.unreadable"), state: t("rv.unreadable"), tone: th.ansi1, mark: "failed" };
    return { line: t("rv.checking"), state: t("rv.checking"), tone: th.dim, mark: "refreshing" };
  },

  rvEdit(k, cx) {
    const m = this.rv?.msgs, value = this.rvAreas[k].value();
    if (!m || value === m[k]) return;
    this.rv = { ...this.rv, msgs: { ...m, [k]: value } };
    this.rvPending[k] = true;
    this.rvRevs[k] = (this.rvRevs[k] ?? 0) + 1;
    const gen = ++this.rvGen;
    cx.notify();
    cx.timer.after(REVIVE_SAVE_MS, (cx) => { if (gen === this.rvGen) this.rvSave(cx); });
  },

  // Every save, switch and reset after the ones before it: each reads Revive's file and writes it back.
  rvQueue(fn) {
    this.rvQueued++;
    const r = this.rvChain.then(fn, fn).finally(() => { this.rvQueued--; });
    this.rvChain = r.catch(() => {});
    return r;
  },

  // The edits not saved yet. One that fails stays pending: the next keystroke tries again with the latest text.
  async rvWrite() {
    const keys = ["pre", "post"].filter((k) => this.rvPending[k]);
    if (!keys.length) return { ok: true };
    for (const k of keys) this.rvPending[k] = false;
    const r = await reviveRun(["messages", "set", ...keys.flatMap((k) => [`--${k}`, this.rv.msgs[k]])]);
    if (!r.ok) for (const k of keys) this.rvPending[k] = true;
    else this.rememberRevive();
    return r.ok ? r : { ...r, saveError: true };
  },

  rvSave(cx) {
    cx.spawn(async (cx) => {
      const r = await this.rvQueue(() => this.rvWrite());
      this.rvError = r.ok ? null : this.notSaved(r.error);
      cx.notify();
    });
  },

  // The switch and the resets: Revive answers with the messages as they now apply. A reset that waited behind other
  // work is dropped if that message was typed in since.
  rvChange(args, cx, stale = () => false) {
    this.rvError = null;
    const revs = { ...this.rvRevs };
    cx.spawn(async (cx) => {
      const r = await this.rvQueue(async () => {
        const saved = await this.rvWrite();
        if (!saved.ok || stale()) return saved.ok ? { ok: true, skipped: true } : saved;
        return reviveRun(["messages", "set", ...args]);
      });
      if (r.skipped) return;
      const next = parseOut(r);
      if (!next) this.rvError = r.saveError ? this.notSaved(r.error) : { title: t("rv.notChanged"), text: t("rv.notChangedText"), detail: r.error };
      else {
        this.rvApply(next, revs);
        this.rememberRevive();
      }
      cx.notify();
    });
  },

  rvReset(k, cx) {
    const rev = this.rvRevs[k] ?? 0;
    this.rvChange(["--reset", k], cx, () => (this.rvRevs[k] ?? 0) !== rev);
  },

  rvInstall(cx) {
    if (this.rvBusy) return;
    this.rvBusy = true; this.rvNote = null;
    cx.notify();
    cx.spawn(async (cx) => {
      const r = await reviveRun(["install"]);
      this.rvBusy = false;
      this.rvNote = r.ok ? { ok: true, text: reviveText(r.out.trim()) } : { ok: false, text: r.error };
      this.loadRevive(cx, { messages: false });
      cx.notify();
    });
  },

  // An agent's icon as Herdr knows it, else its initial on a tile.
  reviveAgentIcon(k) {
    const [name, , alts = []] = REVIVE_AGENTS[k], a = (this.known ?? []).find((x) => [k, ...alts].includes(x.key));
    if (a?.icon) return this.ui.agentIcon(a);
    return this.ui.miniTile(div().text_size(11).font_semibold().text_color(theme().muted).child(name[0].toUpperCase()));
  },

  // The page's sections: install, after a reboot, before a reboot; one quiet line while Revive isn't installed.
  reviveBody(th) {
    const { sec, sub, button, mark, icon, message, miniTile, card } = this.ui, s = this.reviveSetup(), msgs = this.rv?.msgs, todo = Boolean(s?.missing.length);
    if (this.rv?.version === null) {
      return [h_flex().flex_none().gap(8).items_center().child(icon(SECTIONS.revive, 13, th.dim)).child(sub(t("rv.absent")).flex_1().min_w(0))
        .child(button("vh-rv-mods", t("ov.seeMods"), (cx) => this.openSection("mods", cx), { kind: "soft", sm: true }))];
    }
    const status = (ok, okText, missText) => h_flex().flex_none().gap(6).items_center().child(mark(ok ? "success" : "warning", 12))
      .child(div().text_size(11.5).text_color(ok ? th.muted : th.ansi3).child(ok ? okText : missText));
    const line = (iconEl, name, right) => h_flex().h(30).gap(10).items_center().child(iconEl).child(div().flex_1().min_w(0).truncate().text_size(12.5).child(name)).child(right);
    const shellTile = () => miniTile(icon("square-terminal", 13, th.muted));

    let install;
    if (s) {
      install = card(todo).gap(2)
        .children(s.agents.map((k) => { const [name, type] = REVIVE_AGENTS[k]; return line(this.reviveAgentIcon(k), name, status(Boolean(this.rv.doctor[k]), t(`rv.${type}Ok`), t(`rv.${type}Missing`))); }))
        .children(s.shells.length ? s.shells.map((sh) => line(shellTile(), sh, status(true, t("rv.shellOk")))) : [line(shellTile(), t("rv.shell"), status(false, "", t("rv.shellMissing")))])
        .child(sub(t("rv.remembered")).mt(2))
        .when(todo, (el) => el.child(h_flex().gap(10).items_center().mt(8)
          .child(sub(t("rv.installHint"), th.muted).flex_1().min_w(0).whitespace_normal())
          .child(button("vh-rv-install", this.rvBusy ? t("rv.installing") : t("rv.install"), (cx) => this.rvInstall(cx), { kind: "primary", sm: true, busy: this.rvBusy }))));
    } else if (this.rv?.failed) install = message(th.ansi1, "failed", t("rv.unreadable"), this.rv.failed);
    else install = sub(t("rv.checking"));
    const note = this.rvNote && (this.rvNote.ok ? message(th.ansi2, "success", t("rv.installed"), this.rvNote.text) : message(th.ansi1, "failed", t("rv.installFailed"), this.rvNote.text));

    const box = (k, dim) => div().id(`vh-rv-${k}`).w_full().px(10).py(8).rounded(7).bg(th.foreground + "0d").border_1()
      .border_color(this.rvTyping === k ? th.accent : th.foreground + "24").cursor_text().when(dim, (el) => el.opacity(0.55))
      .child(Textarea.new(this.rvAreas[k]).w_full().text_size(12.5).text_color(th.foreground));
    const differs = (k) => Boolean(msgs) && msgs[k] !== msgs.defaults?.[k];
    const reset = (k) => button(`vh-rv-reset-${k}`, t("rv.reset"), (cx) => this.rvReset(k, cx), { kind: "ghost", sm: true, icon: "undo-2" });
    const unread = this.rv?.msgsFailed ? message(th.ansi1, "failed", t("rv.msgsUnreadable"), this.rv.msgsFailed) : sub(t("rv.loading"));
    const after = msgs ? card(false).gap(10)
      .child(h_flex().gap(12).items_center()
        .child(v_flex().flex_1().min_w(0).gap(2).child(div().text_size(12.5).child(t("rv.postSwitch"))).child(sub(t("rv.postHint"), th.muted).whitespace_normal()))
        // The base Switch draws nothing by itself: styled as calendar-day's and stats-panel's.
        .child(Switch.new("vh-rv-post-on").on_mouse_down("left", (_e, cx) => cx.stop_propagation()).checked(Boolean(msgs.postOn))
          .on_change((v, cx) => this.rvChange(["--post-on", v ? "on" : "off"], cx))
          .w(30).h(18).p(2).flex().flex_none().rounded_full().cursor_pointer().bg(msgs.postOn ? th.accent : th.foreground + "24").when(Boolean(msgs.postOn), (el) => el.justify_end())
          .child(div().size(14).rounded_full().bg(msgs.postOn ? th.accent_foreground ?? th.background : th.muted))))
      .child(box("post", !msgs.postOn))
      .when(differs("post"), (el) => el.child(h_flex().child(reset("post")))) : unread;
    const before = msgs ? card(false).gap(10)
      .child(sub(t("rv.preHint"), th.muted).whitespace_normal())
      .child(box("pre", false))
      .child(h_flex().gap(8).items_center()
        .child(h_flex().flex_1().min_w(0).gap(6).items_center().child(icon("megaphone", 12, th.dim)).child(sub(t("rv.preWhere")).min_w(0).truncate()))
        .when(differs("pre"), (el) => el.child(reset("pre")))) : null;
    return [
      this.rvError ? message(th.ansi1, "failed", this.rvError.title, this.rvError.text, { tip: this.rvError.detail }) : null,
      sec(t("rv.sec.agents"), install, note),
      sec(t("rv.sec.after"), after),
      before ? sec(t("rv.sec.before"), before) : null,
    ];
  },

  reviveView(th) {
    const { button, mono } = this.ui, r = this.reviveState();
    let { state, tone, mark } = r;
    if (this.rvBusy) { state = t("rv.installing"); tone = th.working; mark = "working"; }
    else if (this.rvError) { state = this.rvError.title; tone = th.ansi1; mark = "failed"; }
    const right = this.rv?.version ? div().font_family(mono).text_size(10.5).text_color(th.dim).child(`v${this.rv.version}`) : null;
    return { state, tone, mark, right, body: this.reviveBody(th) };
  },

};
