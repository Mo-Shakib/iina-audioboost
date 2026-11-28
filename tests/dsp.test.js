"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { buildGraph } = require("../src/filters.js");
const { PRESETS, DEFAULTS, selectPreset } = require("../src/settings.js");
const available = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;

function processAudio(graph, source, channels = 2, rate = 48000) {
  const result = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", source,
    "-af", graph || "anull", "-ar", String(rate), "-ac", String(channels), "-t", "0.5", "-f", "f32le", "pipe:1"], { maxBuffer: 8 * 1024 * 1024 });
  assert.equal(result.status, 0, result.stderr?.toString());
  let peak = 0;
  for (let i = 0; i < result.stdout.length; i += 4) {
    const sample = result.stdout.readFloatLE(i);
    assert.ok(Number.isFinite(sample));
    peak = Math.max(peak, Math.abs(sample));
  }
  assert.ok(result.stdout.length > 0);
  return { peak, data: result.stdout };
}

test("FFmpeg: all presets render mono, stereo and 5.1 at 44.1/48 kHz", { skip: !available }, () => {
  for (const p of PRESETS) {
    for (const [layout, count, rate] of [["mono", 1, 44100], ["stereo", 2, 48000], ["5.1", 6, 48000]]) {
      processAudio(buildGraph(selectPreset(DEFAULTS, p.id)), "anoisesrc=d=0.6:c=pink:r=" + rate + ":a=0.1,aformat=channel_layouts=" + layout, count, rate);
    }
  }
});
test("FFmpeg: maximum boost remains under limiter ceiling and bypass preserves samples", { skip: !available }, () => {
  const source = "aevalsrc=0.95*sin(2*PI*100*t):s=48000:d=0.6";
  const state = { enabled: true, preset: "custom", gain: 18, clarity: 100, compression: 100, bass: 12, limiter: true };
  const limited = processAudio(buildGraph(state), source);
  const unlimited = processAudio(buildGraph({ ...state, limiter: false }), source);
  assert.ok(limited.peak <= 0.8913, "ceiling: " + limited.peak);
  assert.ok(unlimited.peak > 1, "test signal must otherwise clip");
  const original = processAudio("anull", source);
  const bypass = processAudio(buildGraph({ ...state, enabled: false }), source);
  assert.deepEqual(bypass.data, original.data);
});
test("FFmpeg: volume gain lifts quiet audio and compression reduces the loud/quiet ratio", { skip: !available }, () => {
  const state = { enabled: true, preset: "custom", gain: 0, clarity: 0, compression: 0, bass: 0, limiter: false };
  const quiet = "aevalsrc=0.005*sin(2*PI*440*t):s=48000:d=0.6";
  const baseline = processAudio(buildGraph(state), quiet).peak;
  const boosted = processAudio(buildGraph({ ...state, gain: 6 }), quiet).peak;
  assert.ok(Math.abs(boosted / baseline - Math.pow(10, 6 / 20)) < 0.01);
  const loud = "aevalsrc=0.8*sin(2*PI*440*t):s=48000:d=0.6";
  const graph = buildGraph({ ...state, compression: 100 });
  assert.ok(processAudio(graph, loud).peak / processAudio(graph, quiet).peak < 100);
});
