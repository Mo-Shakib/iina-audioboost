"use strict";

const RANGES = { gain: [-12, 18, 0.5], clarity: [0, 100, 1], compression: [0, 100, 1], bass: [-12, 12, 0.5] };
const PRESETS = [
  { id: "original", name: "Original", detail: "Unprocessed playback", gain: 0, clarity: 0, compression: 0, bass: 0 },
  { id: "dialogue", name: "Dialogue", detail: "Bring voices forward", gain: 3, clarity: 65, compression: 35, bass: -2 },
  { id: "night", name: "Night Mode", detail: "Softer peaks, steadier voices", gain: 4, clarity: 45, compression: 85, bass: -4 },
  { id: "cinema", name: "Cinema", detail: "Fuller sound, gentle control", gain: 1, clarity: 20, compression: 15, bass: 3 },
  { id: "bass", name: "Bass Boost", detail: "Add warmth and low-end weight", gain: 0, clarity: 0, compression: 15, bass: 6 },
  { id: "podcast", name: "Podcast", detail: "Focused, consistent speech", gain: 3, clarity: 75, compression: 60, bass: -3 },
  { id: "volume", name: "Volume Boost", detail: "Lift quiet recordings", gain: 9, clarity: 10, compression: 40, bass: 0 }
];
const DEFAULTS = { enabled: false, preset: "original", gain: 0, clarity: 0, compression: 0, bass: 0, limiter: true };
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

function sanitize(raw) {
  const value = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const result = {
    enabled: typeof value.enabled === "boolean" ? value.enabled : DEFAULTS.enabled,
    preset: PRESETS.some(p => p.id === value.preset) || value.preset === "custom" ? value.preset : "original",
    limiter: typeof value.limiter === "boolean" ? value.limiter : true
  };
  Object.keys(RANGES).forEach(key => {
    const range = RANGES[key];
    const number = typeof value[key] === "number" && Number.isFinite(value[key]) ? value[key] : DEFAULTS[key];
    result[key] = Math.round(Math.max(range[0], Math.min(range[1], number)) / range[2]) * range[2];
  });
  // Never claim a named preset when its controls no longer match.
  const preset = PRESETS.find(p => p.id === result.preset);
  if (preset && Object.keys(RANGES).some(key => result[key] !== preset[key])) result.preset = "custom";
  return result;
}

function selectPreset(state, id) {
  const preset = PRESETS.find(p => p.id === id);
  if (!preset) return sanitize(state);
  return sanitize(Object.assign({}, state, preset, { preset: id, enabled: id !== "original", limiter: true }));
}

function updateControl(state, key, value) {
  if (key !== "enabled" && key !== "limiter" && !own(RANGES, key)) return sanitize(state);
  const next = Object.assign({}, state);
  if (own(RANGES, key)) {
    if (typeof value !== "number" || !Number.isFinite(value)) return sanitize(state);
    next.preset = "custom";
  } else if (typeof value !== "boolean") return sanitize(state);
  next[key] = value;
  return sanitize(next);
}

module.exports = { RANGES, PRESETS, DEFAULTS, sanitize, selectPreset, updateControl };
