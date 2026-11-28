"use strict";

// IINA creates this entry independently for every player window.
const { createPlugin } = require("./src/controller.js");
const audioBoost = createPlugin(iina, { setTimeout, clearTimeout });
