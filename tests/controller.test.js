"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createPlugin } = require("../src/controller.js");
const { harness } = require("./helpers.js");
const { LABEL } = require("../src/filters.js");

function start(options) {
  const h = harness(options);
  h.plugin = createPlugin(h.api, h.timers);
  assert.ok(!h.posted.some(p => p[0] === "load"), "must wait for window-loaded");
  h.emit("iina.window-loaded"); h.timers.flush(); h.send("ready");
  return h;
}

test("sidebar handshake, menus, presets and persistence use documented API signatures", () => {
  const h = start();
  h.send("preset", "night"); h.timers.flush();
  assert.equal(h.latest().result.active, true);
  assert.equal(h.store.audioState.preset, "night");
  assert.equal(h.store.synced, 1);
  assert.equal(h.items.find(i => i.title === "Enable AudioBoost").selected, true);
  assert.equal(h.items[0].keyBinding, "Alt+Shift+a");
  assert.equal(h.items.find(i => i.title === "Audio Presets").children.find(i => i.title === "Night Mode").selected, true);
  h.send("reset"); h.timers.flush();
  assert.equal(h.latest().result.active, false);
  assert.equal(h.mpv.filters.length, 0);
  assert.equal(h.store.audioState.enabled, false);
});
test("multiple windows keep independent state and closing idle windows cannot overwrite preferences", () => {
  const store = {};
  const a = start({ store }); a.send("preset", "dialogue"); a.timers.flush();
  const b = start({ store });
  assert.equal(b.latest().state.preset, "dialogue");
  b.send("preset", "bass"); b.timers.flush();
  assert.equal(a.latest().state.preset, "dialogue");
  assert.equal(a.mpv.filters[0].label, LABEL);
  a.plugin.dispose();
  assert.equal(store.audioState.preset, "bass");
  assert.equal(b.mpv.filters.length, 1);
});
test("rapid changes coalesce preference writes; disposal flushes and removes listeners/timers", () => {
  const h = start(); h.send("preset", "volume");
  for (let i = 0; i < 10; i += 1) h.send("control", { key: "gain", value: i });
  h.plugin.dispose();
  assert.equal(h.store.audioState.gain, 9);
  assert.equal(h.store.synced, 1);
  assert.equal(h.handlers.size, 0);
  assert.equal(h.timers.size, 0);
  assert.equal(h.mpv.filters.length, 0);
  h.plugin.dispose(); // idempotent
});
test("closing and reopening an idle IINA player core resumes the plugin", () => {
  const h = start(); h.send("preset", "night");
  h.emit("iina.window-will-close");
  assert.equal(h.mpv.filters.length, 0);
  assert.equal(h.store.audioState.preset, "night");
  assert.equal(h.timers.size, 0);
  assert.ok(h.handlers.size > 0);
  h.emit("mpv.audio-reconfig"); h.timers.flush();
  assert.equal(h.mpv.filters.length, 0);
  h.emit("iina.file-loaded"); h.timers.flush();
  assert.equal(h.latest().result.active, true);
  assert.equal(h.latest().state.preset, "night");
});
test("playback changes reapply once, end-file bypasses, passthrough waits", () => {
  const h = start(); h.send("preset", "podcast"); h.timers.flush();
  h.emit("mpv.audio-reconfig"); h.emit("mpv.audio-reconfig"); h.timers.flush();
  assert.equal(h.mpv.calls.filter(c => c[1][0] === "add").length, 1);
  h.emit("mpv.end-file"); assert.equal(h.mpv.filters.length, 0);
  h.mpv.setReady(false); h.emit("iina.file-loaded"); h.timers.flush();
  assert.equal(h.latest().result.status, "waiting");
  h.mpv.setReady(true); h.emit("mpv.audio-reconfig"); h.timers.flush();
  assert.equal(h.latest().result.active, true);
  const passthrough = start({ passthrough: true }); passthrough.send("preset", "volume");
  assert.equal(passthrough.latest().result.status, "waiting");
});
test("external filter modifications show an error without recursive filter changes", () => {
  const h = start(); h.send("preset", "dialogue");
  h.mpv.filters[0].enabled = false; h.emit("mpv.af.changed");
  assert.equal(h.latest().result.status, "error");
  assert.equal(h.mpv.filters.length, 0);
  h.emit("mpv.af.changed"); h.emit("mpv.audio-reconfig"); h.timers.flush();
  assert.equal(h.latest().result.status, "error");
  assert.equal(h.mpv.filters.length, 0);
  h.send("retry");
  assert.equal(h.latest().result.active, true);
});
test("enabling on an existing player restores saved processing without a file-loaded event", () => {
  const saved = { enabled: true, preset: "custom", gain: 6, clarity: 0, compression: 0, bass: 0, limiter: true };
  const h = harness({ store: { audioState: saved } });
  createPlugin(h.api, h.timers);
  h.timers.flush();
  assert.equal(h.mpv.filters.length, 1);
  assert.ok(!h.posted.some(p => p[0] === "load"));
});
test("unreadable active filter state reports uncertainty instead of staying active", () => {
  const h = start(); h.send("preset", "dialogue");
  h.api.mpv.getNative = () => { throw new Error("cannot read properties"); };
  h.emit("mpv.af.changed");
  assert.equal(h.latest().result.active, false);
  assert.match(h.latest().result.error, /Could not verify/);
});
test("shutdown skips mpv calls, persistence errors are visible and shortcuts can be disabled", () => {
  const h = start({ rejectSave: true, store: { shortcuts: false } });
  assert.equal(h.items[0].keyBinding, undefined);
  h.send("preset", "volume"); h.timers.flush();
  assert.match(h.latest().persistenceError, /could not be saved/);
  const count = h.mpv.calls.length;
  h.api.mpv.getNative = () => { throw new Error("dead core"); };
  h.emit("mpv.shutdown");
  assert.equal(h.mpv.calls.length, count);
  assert.equal(h.handlers.size, 0);
});
