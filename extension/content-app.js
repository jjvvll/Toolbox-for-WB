// Runs in the Toolbox app's own tab (registered by background.js for the address set on the options page).
// Passes the panel's questions to the app (components/extension-bridge.tsx) and the answers back.
(function () {
  if (window.__toolboxRelay) return;
  window.__toolboxRelay = true;
  var pending = new Map();
  window.addEventListener("message", function (e) {
    if (e.source !== window || !e.data || e.data.toolbox !== "res") return;
    var done = pending.get(e.data.id);
    if (done) {
      pending.delete(e.data.id);
      done(e.data);
    }
  });
  chrome.runtime.onMessage.addListener(function (msg, _sender, send) {
    if (!msg || msg.toolbox !== "ask") return;
    var id = Math.random().toString(36).slice(2);
    var timer = setTimeout(function () {
      pending.delete(id);
      send({ ok: false, error: "The Toolbox page didn't answer. Reload that tab and try again." });
    }, 5000);
    pending.set(id, function (res) {
      clearTimeout(timer);
      send(res);
    });
    window.postMessage({ toolbox: "req", id: id, type: msg.type, payload: msg.payload }, location.origin);
    return true;
  });
})();
