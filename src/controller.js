"use strict";

const { PRESETS, DEFAULTS, sanitize, selectPreset, updateControl } = require("./settings.js");
const { FilterEngine } = require("./engine.js");

function createPlugin(api, timers) {
  const engine = new FilterEngine(api.mpv);
  let state;
  try { state = sanitize(api.preferences.get("audioState")); } catch (_) { state = sanitize(DEFAULTS); }
  let result = { active: false, status: "waiting", error: "" };
  let persistenceError = "";
  let disposed = false;
  let suspended = false;
  let ended = false;
  let needsRetry = false;
  let loaded = false;
  let timer = null;
  let saveTimer = null;
  let pendingSave = false;
  const listeners = [];
  const menuPresets = [];
  let enableItem;

  function log(error) { api.console.error("AudioBoost: " + String(error)); }
  function publish() {
    if (disposed) return;
    if (enableItem) enableItem.selected = state.enabled;
    menuPresets.forEach(item => { item.menu.selected = state.preset === item.id; });
    api.menu.forceUpdate();
    if (loaded) api.sidebar.postMessage("state", { state, result, persistenceError, presets: PRESETS });
  }
  function save() {
    saveTimer = null;
    if (!pendingSave) return;
    pendingSave = false;
    try {
      api.preferences.set("audioState", state);
      api.preferences.sync();
      persistenceError = "";
    } catch (error) {
      persistenceError = "Your settings could not be saved.";
      log(error);
    }
    publish();
  }
  function persistSoon() {
    pendingSave = true;
    if (saveTimer !== null) timers.clearTimeout(saveTimer);
    saveTimer = timers.setTimeout(save, 300);
  }
  function audioReady() {
    if (ended) return false;
    try {
      const params = api.mpv.getNative("audio-params");
      const output = api.mpv.getNative("audio-out-params");
      // Do not change bitstream/passthrough settings. Filters need decoded PCM.
      return !!(params && params.samplerate > 0 && output && output.samplerate > 0 &&
        !String(output.format || "").toLowerCase().includes("spdif"));
    } catch (_) { return false; }
  }
  function apply() {
    timer = null;
    if (disposed || suspended) return;
    result = engine.apply(state, audioReady());
    if (result.error) log(result.error);
    publish();
  }
  function schedule(immediate) {
    if (disposed || suspended) return;
    if (needsRetry && !immediate) return;
    if (timer !== null) timers.clearTimeout(timer);
    timer = null;
    if (immediate) apply();
    else timer = timers.setTimeout(apply, 120);
  }
  function change(next) {
    if (disposed) return;
    state = sanitize(next);
    needsRetry = false;
    engine.resetFailure();
    persistSoon();
    schedule(true);
  }
  function preset(id) {
    if (PRESETS.some(p => p.id === id)) change(selectPreset(state, id));
  }
  function listen(name, callback) { listeners.push([name, api.event.on(name, callback)]); }
  function loadSidebar() {
    if (loaded || disposed) return;
    // loadFile clears message listeners; register them afterwards.
    api.sidebar.loadFile("ui/sidebar.html");
    loaded = true;
    api.sidebar.onMessage("ready", publish);
    api.sidebar.onMessage("preset", id => preset(id));
    api.sidebar.onMessage("control", data => {
      if (data && typeof data === "object") change(updateControl(state, data.key, data.value));
    });
    api.sidebar.onMessage("reset", () => change(DEFAULTS));
    api.sidebar.onMessage("retry", () => { needsRetry = false; engine.resetFailure(); schedule(true); });
  }
  function dispose(skipMPV) {
    if (disposed) return;
    if (timer !== null) timers.clearTimeout(timer);
    if (saveTimer !== null) timers.clearTimeout(saveTimer);
    timer = saveTimer = null;
    save();
    disposed = true;
    if (!skipMPV) { try { engine.remove(); } catch (error) { log(error); } }
    listeners.forEach(pair => api.event.off(pair[0], pair[1]));
    api.menu.removeAllItems();
  }
  function suspend() {
    if (disposed || suspended) return;
    // IINA reuses idle player cores. Keep lifecycle listeners for the next file.
    suspended = true;
    ended = true;
    if (timer !== null) timers.clearTimeout(timer);
    if (saveTimer !== null) timers.clearTimeout(saveTimer);
    timer = saveTimer = null;
    result = { active: false, status: "waiting", error: "" };
    save();
    try { engine.remove(); } catch (error) { log(error); }
    publish();
  }

  let shortcuts = true;
  try { shortcuts = api.preferences.get("shortcuts") !== false; } catch (_) { /* defaults */ }
  const key = value => shortcuts ? { keyBinding: value } : {};
  api.menu.addItem(api.menu.item("Show AudioBoost", () => { loadSidebar(); api.sidebar.show(); }, key("Alt+Shift+a")));
  enableItem = api.menu.item("Enable AudioBoost", () => change(Object.assign({}, state, { enabled: !state.enabled })), key("Alt+Shift+e"));
  api.menu.addItem(enableItem);
  const presetsMenu = api.menu.item("Audio Presets");
  PRESETS.forEach(p => {
    const item = api.menu.item(p.name, () => preset(p.id));
    menuPresets.push({ id: p.id, menu: item });
    presetsMenu.addSubmenuItem(item);
  });
  api.menu.addItem(presetsMenu);
  api.menu.addItem(api.menu.item("Next Audio Preset", () => {
    const index = PRESETS.findIndex(p => p.id === state.preset);
    preset(PRESETS[(index + 1) % PRESETS.length].id);
  }, key("Alt+Shift+p")));
  api.menu.addItem(api.menu.item("Reset to Original Audio", () => change(DEFAULTS), key("Alt+Shift+r")));

  listen("iina.window-loaded", () => { suspended = false; loadSidebar(); schedule(false); });
  listen("iina.file-loaded", () => { suspended = false; ended = false; needsRetry = false; loadSidebar(); engine.resetFailure(); schedule(false); });
  listen("mpv.audio-reconfig", () => schedule(false));
  listen("mpv.af.changed", () => {
    if (disposed || suspended || engine.busy) return;
    try {
      if (!engine.audit()) {
        needsRetry = true;
        engine.remove();
        result = { active: false, status: "error", error: "Audio filters changed outside AudioBoost. Retry to reapply." };
        publish();
      }
    } catch (error) {
      needsRetry = true;
      result = { active: false, status: "error", error: "Could not verify AudioBoost's filters. Retry or restart this player window." };
      log(error);
      publish();
    }
  });
  listen("mpv.end-file", () => {
    if (disposed || suspended) return;
    ended = true;
    if (timer !== null) timers.clearTimeout(timer);
    timer = null;
    try { engine.remove(); } catch (error) { log(error); }
    result = { active: false, status: "waiting", error: "" };
    publish();
  });
  listen("iina.window-will-close", suspend);
  // On mpv shutdown the instance is being destroyed; avoid commands to a dead core.
  listen("mpv.shutdown", () => dispose(true));
  publish();
  // Also restore saved state when enabled while a file is already playing.
  schedule(false);
  return { dispose, getState: () => sanitize(state) };
}

module.exports = { createPlugin };
