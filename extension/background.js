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

chrome.runtime.onInstalled.addListener(() => registerRelay().catch(() => {}));
chrome.runtime.onStartup.addListener(() => registerRelay().catch(() => {}));
chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === "register-relay") registerRelay().catch(() => {});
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
