importScripts("inject.js");

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

const DEFAULT_APPS = "http://localhost:3000 https://toolbox-for-wb.vercel.app";

/** Every address the Toolbox runs at (Options: more than one, separated by spaces or commas). */
async function appOrigins() {
  const { appUrl } = await chrome.storage.local.get("appUrl");
  const out = [];
  for (const part of String(appUrl || DEFAULT_APPS).split(/[\s,]+/).filter(Boolean)) {
    try {
      const o = new URL(/^https?:\/\//i.test(part) ? part : `https://${part}`).origin;
      if (!out.includes(o)) out.push(o);
    } catch {
      // not an address: skipped
    }
  }
  return out;
}

/** Makes the relay script run in the Toolbox app's tabs (and in the ones already open). */
async function registerRelay() {
  const origins = await appOrigins();
  try {
    await chrome.scripting.unregisterContentScripts({ ids: ["toolbox-relay"] });
  } catch {
    // not registered yet
  }
  if (!origins.length) return;
  const matches = origins.map((o) => o + "/*");
  await chrome.scripting.registerContentScripts([{ id: "toolbox-relay", matches, js: ["content-app.js"], runAt: "document_idle", persistAcrossSessions: true }]);
  for (const tab of await chrome.tabs.query({ url: matches })) chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content-app.js"] }).catch(() => {});
}

chrome.runtime.onInstalled.addListener(() => (registerRelay().catch(() => {}), setUpFloat().catch(() => {})));
chrome.runtime.onStartup.addListener(() => (registerRelay().catch(() => {}), setUpFloat().catch(() => {})));
chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === "register-relay") registerRelay().catch(() => {});
});

// ---------- the floating colours (float.js) ----------

/** Puts the floating colours in every tab while they're on, and nowhere while they're off. */
async function setUpFloat() {
  const { float } = await chrome.storage.local.get("float");
  try {
    await chrome.scripting.unregisterContentScripts({ ids: ["toolbox-float"] });
  } catch {
    // not registered
  }
  if (!float || !float.on) return; // the tabs that have it take it away themselves
  const matches = ["http://*/*", "https://*/*"];
  await chrome.scripting.registerContentScripts([{ id: "toolbox-float", matches, js: ["float.js"], runAt: "document_idle", persistAcrossSessions: true }]);
  for (const tab of await chrome.tabs.query({ url: matches, discarded: false })) chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["float.js"] }).catch(() => {});
  await refreshFloat();
}

/** The open client and their colours: from the Toolbox tab, or the database when none is open (asked at most every 30 s). */
async function readState() {
  const origins = await appOrigins();
  const tabs = origins.length ? await chrome.tabs.query({ url: origins.map((o) => o + "/*") }) : [];
  for (const t of tabs.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))) {
    try {
      const res = await chrome.tabs.sendMessage(t.id, { toolbox: "ask", type: "state" });
      if (res && res.ok) return res.data;
    } catch {
      // not ready, or not the Toolbox: the next one
    }
  }
  const { floatDbAt = 0 } = await chrome.storage.session.get("floatDbAt");
  if (Date.now() - floatDbAt < 30000) return null;
  await chrome.storage.session.set({ floatDbAt: Date.now() });
  for (const origin of origins) {
    try {
      const res = await fetch(origin + "/api/companion", { credentials: "include", cache: "no-store" });
      if (res.ok) return await res.json();
    } catch {
      // not running, or offline: the next one
    }
  }
  return null;
}

/** Keeps the floating colours right while the panel is closed. (Open, the panel does it too.) */
async function refreshFloat() {
  const { float } = await chrome.storage.local.get("float");
  if (!float || !float.on) return;
  const state = await readState();
  if (state) await tbSaveFloatColors(state);
}
const refreshFloatQuietly = () => refreshFloat().catch(() => {});
chrome.tabs.onActivated.addListener(refreshFloatQuietly);
chrome.tabs.onUpdated.addListener((_id, change, tab) => void (change.status === "complete" && tab.active && refreshFloatQuietly()));
chrome.windows.onFocusChanged.addListener((id) => void (id !== chrome.windows.WINDOW_ID_NONE && refreshFloatQuietly()));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes.float) return;
  const { oldValue, newValue } = changes.float;
  if (!!(oldValue && oldValue.on) !== !!(newValue && newValue.on)) setUpFloat().catch(() => {});
});

// Work saved for a site is put back when its page loads, if "re-apply on reload" is on for it.
const run = (tabId, func, args) => chrome.scripting.executeScript({ target: { tabId }, func, args, injectImmediately: true }).catch(() => {});

chrome.tabs.onUpdated.addListener(async (tabId, change, tab) => {
  if (!tab.url || !/^https?:/.test(tab.url) || (change.status !== "loading" && change.status !== "complete")) return;
  const key = `site:${new URL(tab.url).origin}`;
  const site = (await chrome.storage.local.get(key))[key];
  if (!site || !site.reapply) return;
  if (site.fillVars) run(tabId, tbFillRoot, [site.fillVars]);
  run(tabId, tbApplyStyle, ["toolbox-root", site.root || ""]);
  run(tabId, tbApplyStyle, ["toolbox-css", site.css || ""]);
  if (change.status !== "complete") return;
  for (const [name, ins] of Object.entries(site.inserts || {})) {
    run(tabId, tbApplyStyle, [`toolbox-css-${name}`, ins.css || ""]);
    run(tabId, tbInsertHtml, [{ key: name, ...ins }]);
  }
});
