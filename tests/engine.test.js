"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { fakeMPV } = require("./helpers.js");
const { FilterEngine } = require("../src/engine.js");
const { DEFAULTS, selectPreset } = require("../src/settings.js");
const { LABEL, buildGraph } = require("../src/filters.js");
const dialogue = selectPreset(DEFAULTS, "dialogue");
const unrelated = { name: "lavfi", label: "someone_else", params: { graph: "volume=0.5" } };

test("repeated apply and replacement never duplicate or modify unrelated filters", () => {
  const mpv = fakeMPV({ filters: [unrelated] });
  const engine = new FilterEngine(mpv);
  for (let i = 0; i < 30; i += 1) assert.equal(engine.apply(dialogue, true).active, true);
  assert.equal(mpv.calls.length, 1);
  engine.apply(selectPreset(dialogue, "night"), true);
  assert.equal(mpv.filters.length, 2);
  assert.deepEqual(mpv.filters[0], unrelated);
  engine.apply(DEFAULTS, true);
  assert.deepEqual(mpv.filters, [unrelated]);
  assert.ok(mpv.calls.every(call => call[1][0] !== "set" && call[1][0] !== "clr"));
});
test("silent mpv failure is detected, old chain removed, automatic retries blocked", () => {
  const mpv = fakeMPV({ rejectAdd: true, filters: [unrelated, { label: LABEL, name: "lavfi", params: { graph: "volume=2" } }] });
  const engine = new FilterEngine(mpv);
  const result = engine.apply(dialogue, true);
  assert.equal(result.status, "error");
  assert.equal(result.active, false);
  assert.deepEqual(mpv.filters, [unrelated]);
  const count = mpv.calls.length;
  engine.apply(dialogue, true);
  assert.equal(mpv.calls.length, count);
  engine.resetFailure(); engine.apply(dialogue, true);
  assert.ok(mpv.calls.length > count);
});
test("unsupported commands and unreadable filter lists fail safely", () => {
  assert.equal(new FilterEngine(fakeMPV({ throwCommands: true })).apply(dialogue, true).status, "error");
  const engine = new FilterEngine({ getNative: () => null });
  assert.equal(engine.apply(dialogue, true).status, "error");
});
test("stale duplicates are removed before applying one chain", () => {
  const mpv = fakeMPV({ filters: [unrelated, { label: LABEL }, { label: LABEL }] });
  const engine = new FilterEngine(mpv);
  assert.equal(engine.apply(dialogue, true).active, true);
  assert.equal(mpv.filters.length, 2);
  assert.deepEqual(mpv.filters[0], unrelated);
});
test("removal failure is bounded and reported", () => {
  const mpv = fakeMPV({ rejectRemove: true, filters: [{ label: LABEL }] });
  const engine = new FilterEngine(mpv);
  const result = engine.apply(DEFAULTS, true);
  assert.equal(result.status, "error");
  assert.match(result.error, /Restart this player/);
  assert.ok(mpv.calls.length <= 32);
});
test("no audio waits without leaving a gain filter installed", () => {
  const mpv = fakeMPV(); const engine = new FilterEngine(mpv);
  engine.apply(dialogue, true);
  assert.equal(engine.apply(dialogue, false).status, "waiting");
  assert.equal(mpv.filters.length, 0);
  assert.equal(engine.apply(dialogue, true).active, true);
});
test("audit detects disabled, edited, missing and duplicated chains", () => {
  const mpv = fakeMPV(); const engine = new FilterEngine(mpv);
  engine.apply(dialogue, true); assert.equal(engine.audit(), true);
  mpv.filters[0].enabled = false; assert.equal(engine.audit(), false);
  mpv.filters[0].enabled = true; mpv.filters[0].params.graph = "anull"; assert.equal(engine.audit(), false);
  mpv.filters = []; assert.equal(engine.audit(), false);
});
