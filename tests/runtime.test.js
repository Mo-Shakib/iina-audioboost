"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { harness } = require("./helpers.js");

test("entry executes with IINA's minimal CommonJS wrapper and no Node/browser globals", () => {
  const root = path.resolve(__dirname, "..");
  const h = harness();
  const context = vm.createContext({ iina: h.api, setTimeout: h.timers.setTimeout, clearTimeout: h.timers.clearTimeout });
  const stack = [root];
  // Match IINA: each module has only `module = {}`, and require resolves from its file.
  context.require = name => {
    const file = path.resolve(stack.at(-1), name);
    assert.ok(file.startsWith(root + path.sep));
    stack.push(path.dirname(file));
    try { return vm.runInContext("(function(){ const module = {};\n" + fs.readFileSync(file, "utf8") + "\nreturn module.exports; })()", context, { filename: file }); }
    finally { stack.pop(); }
  };
  vm.runInContext(fs.readFileSync(path.join(root, "main.js"), "utf8"), context);
  h.emit("iina.window-loaded"); h.timers.flush();
  h.send("preset", "dialogue"); h.timers.flush();
  assert.equal(h.latest().result.active, true);
  h.emit("iina.window-will-close");
  assert.equal(h.mpv.filters.length, 0);
});
