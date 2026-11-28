"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { DEFAULTS, PRESETS, sanitize, selectPreset, updateControl } = require("../src/settings.js");
const { buildGraph } = require("../src/filters.js");

test("all seven presets have valid bounded controls and deterministic graphs", () => {
  assert.equal(PRESETS.length, 7);
  for (const p of PRESETS) {
    const state = selectPreset(DEFAULTS, p.id);
    assert.equal(state.preset, p.id);
    assert.equal(buildGraph(state), buildGraph(state));
    assert.equal(state.enabled, p.id !== "original");
  }
});
test("untrusted preferences are clamped, quantized and type checked", () => {
  assert.deepEqual(sanitize(null), DEFAULTS);
  assert.deepEqual(sanitize([]), DEFAULTS);
  const state = sanitize({ enabled: "yes", preset: "volume=999;evil", gain: 999, clarity: NaN, compression: Infinity, bass: -99, limiter: "false" });
  assert.deepEqual(state, { enabled: false, preset: "custom", gain: 18, clarity: 0, compression: 0, bass: -12, limiter: true });
  assert.equal(sanitize({ gain: 2.2 }).gain, 2);
  assert.equal(sanitize({ gain: "3" }).gain, 0);
});
test("controls cannot inject graph syntax or object properties", () => {
  for (const value of [null, "9;anull", NaN, Infinity, {}, []]) assert.deepEqual(updateControl(DEFAULTS, "gain", value), DEFAULTS);
  assert.deepEqual(updateControl(DEFAULTS, "__proto__", {}), DEFAULTS);
  assert.deepEqual(selectPreset(DEFAULTS, "__proto__"), DEFAULTS);
  assert.deepEqual(updateControl(DEFAULTS, "enabled", 1), DEFAULTS);
});
test("original is a true bypass; master bypass retains custom controls", () => {
  const dialogue = selectPreset(DEFAULTS, "dialogue");
  const off = updateControl(dialogue, "enabled", false);
  assert.equal(buildGraph(off), "");
  assert.equal(off.clarity, dialogue.clarity);
  assert.equal(buildGraph(updateControl(DEFAULTS, "enabled", true)), "");
  assert.equal(buildGraph(selectPreset(dialogue, "original")), "");
});
test("preset selection restores limiting and edits become custom", () => {
  const state = selectPreset({ ...DEFAULTS, limiter: false }, "bass");
  assert.equal(state.limiter, true);
  const custom = updateControl(state, "gain", 3);
  assert.equal(custom.preset, "custom");
  assert.ok(buildGraph(custom).endsWith("alimiter=limit=0.891251:attack=5:release=80:level=false:latency=true"));
  assert.ok(!buildGraph(updateControl(custom, "limiter", false)).includes("alimiter"));
});
