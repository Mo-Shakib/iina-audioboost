#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, "..");
const info = JSON.parse(fs.readFileSync(path.join(root, "Info.json"), "utf8"));
if (!/^\d+\.\d+\.\d+$/.test(info.version)) throw new Error("Invalid release version");
const output = path.join(root, "dist");
fs.mkdirSync(output, { recursive: true });
const stage = fs.mkdtempSync(path.join(os.tmpdir(), "audioboost-release-"));
// Archive contents are at the ZIP root, matching iina-plugin pack.
const included = ["Info.json", "main.js", "src", "ui", "docs", "README.md", "LICENSE"];
function copy(source, destination) {
  const stat = fs.lstatSync(source);
  if (stat.isSymbolicLink()) throw new Error("Refusing to package a symbolic link: " + source);
  if (stat.isDirectory()) {
    fs.mkdirSync(destination);
    fs.readdirSync(source).sort().forEach(name => copy(path.join(source, name), path.join(destination, name)));
  } else if (stat.isFile()) {
    fs.copyFileSync(source, destination);
    fs.chmodSync(destination, 0o644);
    fs.utimesSync(destination, new Date("2020-01-01T00:00:00Z"), new Date("2020-01-01T00:00:00Z"));
  } else throw new Error("Unsupported package entry: " + source);
}
try {
  included.forEach(name => copy(path.join(root, name), path.join(stage, name)));
  [info.entry, info.preferencesPage, info.helpPage].forEach(file => {
    if (!file || !fs.existsSync(path.join(stage, file))) throw new Error("Missing manifest entry: " + file);
  });
  const files = [];
  function collect(directory) {
    fs.readdirSync(path.join(stage, directory)).sort().forEach(name => {
      const relative = path.join(directory, name);
      if (fs.statSync(path.join(stage, relative)).isDirectory()) collect(relative);
      else files.push(relative);
    });
  }
  collect("");
  const temporaryArchive = path.join(stage, "release.zip");
  execFileSync("zip", ["-X", "-q", temporaryArchive].concat(files), { cwd: stage });
  execFileSync("unzip", ["-tq", temporaryArchive], { stdio: "pipe" });
  const archive = path.join(output, "AudioBoost-" + info.version + ".iinaplgz");
  fs.copyFileSync(temporaryArchive, archive);
  const hash = crypto.createHash("sha256").update(fs.readFileSync(archive)).digest("hex");
  fs.writeFileSync(archive + ".sha256", hash + "  " + path.basename(archive) + "\n");
  console.log("Created " + archive + "\nSHA-256 " + hash);
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
