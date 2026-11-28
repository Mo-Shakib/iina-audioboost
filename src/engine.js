"use strict";

const { LABEL, buildGraph, specification, matches } = require("./filters.js");

class FilterEngine {
  constructor(mpv) {
    this.mpv = mpv;
    this.graph = "";
    this.blocked = null;
    this.busy = false;
  }

  list() {
    const filters = this.mpv.getNative("af");
    if (!Array.isArray(filters)) throw new Error("Cannot read mpv audio filters.");
    return filters.filter(filter => filter && filter.label === LABEL);
  }

  remove() {
    // Normally one entry; bounded cleanup also recovers malformed duplicate lists.
    for (let i = 0; i < 16; i += 1) {
      if (this.list().length === 0) { this.graph = ""; return; }
      this.mpv.command("af", ["remove", "@" + LABEL]);
    }
    if (this.list().length) throw new Error("AudioBoost could not remove its filter. Restart this player window.");
    this.graph = "";
  }

  resetFailure() { this.blocked = null; }

  apply(state, ready) {
    const graph = buildGraph(state);
    this.busy = true;
    try {
      if (!graph || !ready) {
        this.remove();
        return { active: false, status: !graph ? "bypassed" : "waiting", error: "" };
      }
      if (this.blocked === graph) return { active: false, status: "error", error: "This filter chain was rejected. Choose another preset or retry." };
      const owned = this.list();
      if (owned.length === 1 && matches(owned[0], graph)) {
        this.graph = graph;
        return { active: true, status: "active", error: "" };
      }
      if (owned.length > 1) this.remove();
      // mpv replaces an existing filter with this label atomically. Never af set/clr.
      this.mpv.command("af", ["add", specification(graph)]);
      const after = this.list();
      if (after.length !== 1 || !matches(after[0], graph)) throw new Error("mpv rejected the audio filter chain.");
      this.graph = graph;
      return { active: true, status: "active", error: "" };
    } catch (error) {
      this.blocked = graph;
      let cleanup = "";
      try { this.remove(); } catch (failure) { cleanup = " " + failure.message; }
      return { active: false, status: "error", error: "Enhancement unavailable; check IINA's Log Viewer and use decoded PCM audio. " + error.message + cleanup };
    } finally {
      this.busy = false;
    }
  }

  audit() {
    if (this.busy || !this.graph) return true;
    const owned = this.list();
    return owned.length === 1 && matches(owned[0], this.graph);
  }
}

module.exports = { FilterEngine };
