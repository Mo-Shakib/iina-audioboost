"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const root = path.resolve(__dirname, "..");
const zipAvailable = spawnSync("zip", ["-v"], { stdio: "ignore" }).status === 0 && spawnSync("unzip", ["-v"], { stdio: "ignore" }).status === 0;

test("release package has root manifest, complete runtime, valid checksum and no local files", { skip: !zipAvailable }, () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "audioboost package test "));
  try {
    ["Info.json", "main.js", "src", "ui", "docs", "README.md", "LICENSE", "scripts"].forEach(name => fs.cpSync(path.join(root, name), path.join(directory, name), { recursive: true }));
    fs.writeFileSync(path.join(directory, ".env"), "PRIVATE_TEST_VALUE=excluded");
    fs.writeFileSync(path.join(directory, "unrelated.txt"), "excluded");
    const build = () => {
      const result = spawnSync(process.execPath, [path.join(directory, "scripts/package.js")], { encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
    };
    build();
    const info = JSON.parse(fs.readFileSync(path.join(directory, "Info.json")));
    const archive = path.join(directory, "dist", "AudioBoost-" + info.version + ".iinaplgz");
    const first = fs.readFileSync(archive);
    const listing = spawnSync("unzip", ["-Z1", archive], { encoding: "utf8" });
    assert.equal(listing.status, 0, listing.stderr);
    const files = listing.stdout.trim().split("\n");
    for (const required of ["Info.json", info.entry, info.preferencesPage, info.helpPage, "src/engine.js", "ui/sidebar.js", "docs/COMPATIBILITY.md", "LICENSE"]) assert.ok(files.includes(required), required);
    assert.ok(!files.some(file => /(^\.|scripts\/|tests\/|unrelated|node_modules)/.test(file)));
    assert.ok(fs.readFileSync(archive + ".sha256", "utf8").startsWith(crypto.createHash("sha256").update(first).digest("hex")));
    build();
    assert.deepEqual(fs.readFileSync(archive), first, "repeat build should be byte-identical");
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});

test("development installer is idempotent, reversible and refuses unrelated paths", { skip: process.platform === "win32" }, () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "audioboost install test "));
  const destination = path.join(directory, "AudioBoost.iinaplugin-dev");
  const run = (...args) => spawnSync("sh", [path.join(root, "scripts/install-dev.sh"), "--plugin-dir", directory, ...args], { encoding: "utf8" });
  try {
    assert.equal(run().status, 0);
    assert.equal(fs.readlinkSync(destination), root);
    assert.equal(run().status, 0);
    assert.equal(run("--unlink").status, 0);
    assert.ok(!fs.existsSync(destination));
    assert.equal(run("--unlink").status, 0);
    fs.writeFileSync(destination, "leave me alone");
    assert.equal(run().status, 1);
    assert.equal(run("--unlink").status, 1);
    assert.equal(fs.readFileSync(destination, "utf8"), "leave me alone");
    fs.unlinkSync(destination);
    fs.symlinkSync("/unrelated/path", destination);
    assert.equal(run().status, 1);
    assert.equal(run("--unlink").status, 1);
    assert.equal(fs.readlinkSync(destination), "/unrelated/path");
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});
