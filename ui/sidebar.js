"use strict";

(function () {
  const bridge = window.iina;
  const keys = ["gain", "clarity", "compression", "bass"];
  const byId = id => document.getElementById(id);
  const pending = {};
  let connected = false;
  const format = (key, value) => key === "gain" || key === "bass" ? (value > 0 ? "+" : "") + value + " dB" : value + "%";
  function send(name, data) { if (bridge) bridge.postMessage(name, data); }
  function flush(key) {
    clearTimeout(pending[key]);
    delete pending[key];
    send("control", { key, value: Number(byId(key).value) });
  }
  keys.forEach(key => {
    const input = byId(key);
    input.addEventListener("input", () => {
      byId(key + "-value").textContent = format(key, Number(input.value));
      clearTimeout(pending[key]);
      pending[key] = setTimeout(() => flush(key), 120);
    });
    input.addEventListener("change", () => flush(key));
    input.addEventListener("blur", () => send("ready"));
  });
  ["enabled", "limiter"].forEach(key => byId(key).addEventListener("change", () => send("control", { key, value: byId(key).checked })));
  function cancelPending() { Object.keys(pending).forEach(key => { clearTimeout(pending[key]); delete pending[key]; }); }
  byId("reset").addEventListener("click", () => { cancelPending(); send("reset"); });
  byId("retry").addEventListener("click", () => send("retry"));

  function render(data) {
    connected = true;
    const { state, result, presets, persistenceError } = data;
    const container = byId("presets");
    if (!container.children.length) presets.forEach(preset => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.preset = preset.id;
      button.textContent = preset.name;
      button.title = preset.detail;
      button.addEventListener("click", () => { cancelPending(); send("preset", preset.id); });
      container.appendChild(button);
    });
    Array.from(container.children).forEach(button => button.setAttribute("aria-pressed", String(button.dataset.preset === state.preset)));
    const preset = presets.find(p => p.id === state.preset);
    byId("preset-name").textContent = preset ? preset.name : "Custom";
    byId("preset-detail").textContent = preset ? preset.detail : "Your own balance. Saved automatically.";
    keys.forEach(key => {
      const input = byId(key);
      input.disabled = false;
      if (document.activeElement !== input && !pending[key]) {
        input.value = state[key];
        byId(key + "-value").textContent = format(key, state[key]);
      }
    });
    ["enabled", "limiter"].forEach(key => { byId(key).disabled = false; byId(key).checked = state[key]; });
    byId("reset").disabled = false;
    byId("status-dot").className = "dot " + (result.active ? "active" : result.status === "error" ? "error" : "");
    byId("status").textContent = result.active ? "Enhancement active" : result.status === "error" ? "Enhancement unavailable" :
      !state.enabled ? "AudioBoost is off" : state.preset === "original" ? "Original audio · no processing" :
      result.status === "bypassed" ? "Neutral settings · no processing" : "Waiting for decoded audio";
    const notice = byId("notice");
    notice.classList.toggle("error", !!result.error || !!persistenceError);
    notice.textContent = result.error || persistenceError || (!state.enabled ? "Turn on AudioBoost to hear your adjustments." :
      state.preset === "original" ? "Choose a preset or adjust a slider to get started." :
      result.status === "bypassed" ? "Adjust a slider or turn on peak limiting to process audio." :
      !state.limiter ? "Peak limiting is off. Boosted audio may clip." : "Peak limiting on · −1 dBFS ceiling in this chain.");
    byId("retry").hidden = result.status !== "error";
  }
  if (bridge) {
    bridge.onMessage("state", render);
    send("ready");
    // Recover a ready message sent before IINA attached the message handler.
    const handshake = setInterval(() => { if (connected) clearInterval(handshake); else send("ready"); }, 500);
  } else {
    byId("status").textContent = "Open this sidebar in IINA";
    byId("notice").textContent = "Install AudioBoost, then choose Plugin → AudioBoost → Show AudioBoost.";
  }
})();
