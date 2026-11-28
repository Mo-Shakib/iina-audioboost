"use strict";

const { sanitize } = require("./settings.js");
// Scoped to this plugin. Each IINA player has its own mpv instance/filter list.
const LABEL = "org_audioboost_iina_v1";
const decimal = value => String(Number(value.toFixed(6)));

function buildGraph(raw) {
  const s = sanitize(raw);
  if (!s.enabled || s.preset === "original") return "";
  const filters = [];
  if (s.clarity > 0) {
    // Broad presence EQ, not speech extraction. No channel remapping/downmix.
    filters.push("equalizer=f=2500:t=q:w=0.8:g=" + decimal(s.clarity * 0.06));
    filters.push("equalizer=f=250:t=q:w=0.8:g=" + decimal(s.clarity * -0.025));
  }
  if (s.bass !== 0) filters.push("bass=g=" + decimal(s.bass) + ":f=100:t=q:w=0.7");
  if (s.compression > 0) {
    const amount = s.compression / 100;
    const threshold = Math.pow(10, (-12 - 18 * amount) / 20);
    const makeup = Math.pow(10, (6 * amount) / 20);
    filters.push("acompressor=threshold=" + decimal(threshold) + ":ratio=" + decimal(1 + 7 * amount) +
      ":attack=10:release=200:makeup=" + decimal(makeup) + ":knee=2.828427:link=maximum:detection=rms");
  }
  if (s.gain !== 0) filters.push("volume=" + decimal(s.gain) + "dB");
  // Disable alimiter's automatic makeup gain: keep the -1 dBFS ceiling.
  if (s.limiter) filters.push("alimiter=limit=0.891251:attack=5:release=80:level=false:latency=true");
  return filters.join(",");
}

function specification(graph) {
  return "@" + LABEL + ":lavfi=[" + graph + "]";
}

function matches(filter, graph) {
  return filter && filter.label === LABEL && filter.name === "lavfi" && filter.enabled !== false &&
    filter.params && filter.params.graph === graph;
}

module.exports = { LABEL, buildGraph, specification, matches };
