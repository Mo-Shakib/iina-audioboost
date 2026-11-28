"use strict";

const { LABEL } = require("../src/filters.js");

function fakeMPV(options = {}) {
  let filters = (options.filters || []).map(filter => Object.assign({}, filter));
  let ready = options.ready !== false;
  const calls = [];
  return {
    calls,
    get filters() { return filters; },
    set filters(value) { filters = value; },
    setReady(value) { ready = value; },
    getNative(name) {
      if (name === "af") return filters;
      if (name === "audio-params") return ready ? { samplerate: 48000, format: "floatp" } : null;
      if (name === "audio-out-params") return ready ? { samplerate: 48000, format: options.passthrough ? "spdif-ac3" : "floatp" } : null;
      throw new Error("Unexpected property: " + name);
    },
    command(name, args) {
      calls.push([name, args]);
      if (name !== "af") throw new Error("Unexpected command");
      if (options.throwCommands) throw new Error("Permission denied");
      if (options.onCommand) options.onCommand();
      if (args[0] === "remove") {
        if (options.rejectRemove) return;
        // Remove one at a time to exercise duplicate cleanup.
        const index = filters.findIndex(f => f.label === args[1].slice(1));
        if (index >= 0) filters.splice(index, 1);
      } else if (args[0] === "add") {
        if (options.rejectAdd) return; // IINA returns void even when mpv rejects it.
        const graph = args[1].match(/^@[^:]+:lavfi=\[(.*)\]$/)[1];
        const filter = { name: "lavfi", label: LABEL, enabled: true, params: { graph } };
        const index = filters.findIndex(f => f.label === LABEL);
        if (index >= 0) filters[index] = filter;
        else filters.push(filter);
      } else throw new Error("Unsafe filter command: " + args[0]);
    }
  };
}

function harness(options = {}) {
  let counter = 0;
  const tasks = new Map();
  const handlers = new Map();
  const messages = new Map();
  const posted = [];
  const errors = [];
  const store = options.store || {};
  const items = [];
  const timers = {
    setTimeout(callback) { const id = ++counter; tasks.set(id, callback); return id; },
    clearTimeout(id) { tasks.delete(id); },
    flush() {
      for (let i = 0; tasks.size && i < 20; i += 1) {
        const batch = Array.from(tasks.values()); tasks.clear(); batch.forEach(fn => fn());
      }
      if (tasks.size) throw new Error("Timer loop");
    },
    get size() { return tasks.size; }
  };
  const mpv = fakeMPV(options);
  const api = {
    mpv,
    preferences: {
      get: key => store[key],
      set(key, value) { if (options.rejectSave) throw new Error("Disk full"); store[key] = value; },
      sync() { store.synced = (store.synced || 0) + 1; }
    },
    console: { error: message => errors.push(message) },
    menu: {
      item(title, action, opts) { return Object.assign({ title, action, children: [], addSubmenuItem(item) { this.children.push(item); } }, opts); },
      addItem: item => items.push(item),
      forceUpdate() {},
      removeAllItems() { items.length = 0; }
    },
    sidebar: {
      loadFile(file) { messages.clear(); posted.push(["load", file]); },
      show() { posted.push(["show"]); },
      onMessage: (name, fn) => messages.set(name, fn),
      postMessage: (name, data) => posted.push([name, JSON.parse(JSON.stringify(data))])
    },
    event: {
      on(name, fn) { const id = String(++counter); handlers.set(id, { name, fn }); return id; },
      off(name, id) { if (handlers.get(id).name !== name) throw new Error("Invalid off signature"); handlers.delete(id); }
    }
  };
  return {
    api, timers, mpv, store, items, handlers, posted, errors,
    emit(name, data) { Array.from(handlers.values()).filter(h => h.name === name).forEach(h => h.fn(data)); },
    send(name, data) { if (!messages.has(name)) throw new Error("Missing message listener: " + name); messages.get(name)(data); },
    latest() { return posted.filter(item => item[0] === "state").at(-1)?.[1]; }
  };
}

module.exports = { fakeMPV, harness };
