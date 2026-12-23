const $ = (id) => document.getElementById(id);
const GROUP_LABELS = { photo: "Photobook & more", homes: "Homes & listings", styles: "Gallery styles", lowest: "Lowest tier", middle: "Middle tier", premium: "Premium tier", moods: "Moods", effects: "Effects", logo: "Logo add-ons", "logo-hover": "Logo hover", layouts: "New layouts" };
// What the page's opening shows by itself, hidden when a heading design goes in (the design has its own title and pretitle).
const OWN_TITLE = { visionary: [".opening-search__title", ".opening-search__pre-title"], producer: [".opening-title", ".search-form"], masterpiece: [".opening-title", ".search-form"] };

// The openings the designs are made for, found on the page by their element id (the same ids as the Audit and Capture tools):
// "Homepage Opening with Search" for Producer and Masterpiece, "Opening with Search" for Visionary.
const OPENING = {
  producer: { elId: "ff2fdff3-a088-41a3-b3e4-21dd3d28f032", label: "Homepage Opening with Search", fallback: [".opening-with-search"], selector: ".opening-description", ensureParent: ".lp-title-group", ensureClass: "opening-description feature lp-pre-line" },
  visionary: { elId: "bc2e983c-8c71-4c9e-9b1a-970e380ee8de", label: "Opening with Search", fallback: [".opening-search"], selector: ".opening-search__description", ensureParent: ".opening-search__item", ensureClass: "opening-search__description" },
};
OPENING.masterpiece = OPENING.producer;

// Where each part goes when the Selector box is empty. The heading goes into the opening that's already on the page.
// The profile goes into a boxed text (Producer, Masterpiece) or full bleed CTA (Visionary) description: if the page's
// are real sections it adds its own empty one after the opening (`scaffold`) instead of overwriting them.
const DEFAULT_TARGET = {
  heading: { visionary: { selector: ".opening-search__description" }, producer: { selector: ".opening-description" }, masterpiece: { selector: ".opening-description" } },
  profile: {
    visionary: { selector: ".full-bleed-cta__description", scaffold: "full-bleed-cta" },
    producer: { selector: ".boxed-text__description", scaffold: "boxed-text" },
    masterpiece: { selector: ".boxed-text__description", scaffold: "boxed-text" },
  },
};

let tab = null; // the page being edited
let origin = "";
let app = null; // the Toolbox's answer: client, timer, colours
let part = "gallery";
let site = blank();
const themes = new Map();

function blank() {
  return { fillVars: null, place: null, edits: {}, colors: {}, reapply: false, useRoot: false, template: null, gallery: [], heading: null, profile: null, extra: "", selector: { heading: "", profile: "" }, position: { heading: "fill", profile: "fill" }, css: "", root: "", inserts: {} };
}
/** The colors you changed: root variable -> #hex. Every design on this page uses them. */
const changesOf = () => (site.colors = site.colors || {});
const VAR_RE = /var\(\s*(--[\w-]+)\s*(?:,\s*([^)]*))?\)/g;
const withColors = (css) => {
  const c = changesOf();
  return Object.keys(c).length ? css.replace(VAR_RE, (all, name) => (c[name] && /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(c[name]) ? c[name] : all)) : css;
};
function toHex(value) {
  const v = String(value || "").trim();
  let m = v.match(/^#([0-9a-f]{3})$/i);
  if (m) return "#" + m[1].split("").map((c) => c + c).join("").toLowerCase();
  m = v.match(/^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/i);
  if (m) return "#" + m[1].toLowerCase();
  m = v.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
  return m ? "#" + [m[1], m[2], m[3]].map((n) => Math.min(255, +n).toString(16).padStart(2, "0")).join("") : null;
}
const template = () => site.template || (app && app.siteTemplate) || "producer";
const say = (id, text, kind) => {
  const el = $(id);
  el.textContent = text || "";
  el.className = "note" + (kind ? " " + kind : "");
};

// ---------- talking to the database, through the Toolbox's own server ----------
// Signed in with the Toolbox login (its cookie); the extension never holds the database key.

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
  return out.length ? out : [DEFAULT_APPS.split(" ")[0]];
}
const appUrl = async () => (await appOrigins())[0];

/** Asks the open Toolbox tab (its own local copy, ahead of the database). Throws NO_APP when none is open. */
async function ask(type, payload) {
  const origins = await appOrigins();
  // The tab you used last first: the deployed Toolbox and localhost each keep their own local copy.
  const tabs = (await chrome.tabs.query({ url: origins.map((o) => o + "/*") })).sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
  if (!tabs.length) throw new Error("NO_APP");
  let last = new Error("NO_APP");
  for (const t of tabs) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await chrome.tabs.sendMessage(t.id, { toolbox: "ask", type, payload });
        if (res && res.ok) {
          tabHost = new URL(t.url).host;
          return res.data;
        }
        last = new Error((res && res.error) || "The Toolbox didn't answer.");
        break;
      } catch {
        // The relay isn't in that tab yet (opened before the extension): put it there and retry once.
        await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["content-app.js"] }).catch(() => {});
        last = new Error("NO_APP");
      }
    }
  }
  throw last;
}

let tabHost = "";

/** The database through the Toolbox's server: the first address that answers (each has its own login). */
async function api(path, init) {
  let last = new Error("OFFLINE");
  for (const origin of await appOrigins()) {
    let res;
    try {
      res = await fetch(origin + path, { credentials: "include", cache: "no-store", ...init });
    } catch {
      continue;
    }
    if (res.status === 401) {
      last = new Error("LOGIN");
      continue;
    }
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error((body && body.error) || `Request failed (${res.status}).`);
    return body;
  }
  throw last;
}

async function showProblem(err) {
  const banner = $("banner");
  banner.hidden = false;
  const origin = await appUrl();
  if (err.message === "LOGIN") {
    banner.innerHTML = `Open the Toolbox in a tab (or sign in to it in this browser) so I can read your client. <button id="openApp">Open it</button>`;
    $("openApp").onclick = () => chrome.tabs.create({ url: origin });
  } else if (err.message === "OFFLINE") banner.textContent = `Can't reach the Toolbox at ${origin}. Is it running, and is the address in Options right?`;
  else banner.textContent = err.message;
}

// ---------- the top: client, timer, colours ----------

function fmt(ms) {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const two = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${two(m)}:${two(sec)}` : `${two(m)}:${two(sec)}`;
}

function renderTimer() {
  const t = app && app.timer;
  const el = $("timer");
  if (!t) {
    el.textContent = "--:--";
    el.className = "timer paused";
    $("bar").style.width = "0";
    $("status").textContent = app ? "No timer for this client." : "";
    return;
  }
  const left = t.endsAt === null ? t.pausedMs : Math.max(0, t.endsAt - Date.now());
  el.textContent = fmt(left);
  el.className = "timer" + (t.endsAt === null ? " paused" : left < 60000 ? " low" : "");
  $("bar").style.width = t.totalMs ? Math.min(100, (left / t.totalMs) * 100) + "%" : "0";
  $("status").textContent = (t.endsAt === null ? "Paused" : left === 0 ? "Time's up" : "Running") + (t.label ? ` · ${t.label}` : "");
}

let lastColors = "";
let lastFloat = "";
function renderTop() {
  $("client").textContent = (app.note && app.note.title) || (app.client ? "Client" : "No client started");
  const box = $("swatches");
  const colorsKey = JSON.stringify(app.colors || []);
  if (colorsKey !== lastColors) {
    lastColors = colorsKey;
  box.replaceChildren(
    ...(app.colors || []).map((c) => {
      const b = document.createElement("button");
      b.className = "sw";
      b.style.background = c.hex;
      b.title = `${c.hex}${c.names && c.names.length ? "  ·  " + c.names.join(", ") : ""}\nClick to copy`;
      b.onclick = () => navigator.clipboard.writeText(c.hex);
      return b;
    }),
  );
  }
  const floatKey = colorsKey + $("client").textContent;
  if (floatKey !== lastFloat) {
    lastFloat = floatKey;
    tbSaveFloatColors(app).catch(() => {});
  }
  renderTimer();
}

// The floating colours (float.js): background.js adds them to the tabs or takes them away.
$("floatOn").onchange = async () => {
  const { float } = await chrome.storage.local.get("float");
  if (app) await tbSaveFloatColors(app);
  await chrome.storage.local.set({ float: { ...float, on: $("floatOn").checked } });
};
const showFloat = (float) => ($("floatOn").checked = !!(float && float.on));
chrome.storage.local.get("float").then((got) => showFloat(got.float));
chrome.storage.onChanged.addListener((changes, area) => area === "local" && changes.float && showFloat(changes.float.newValue)); // closed on a page

const rootCss = () => (app && app.vars ? ":root {\n" + Object.entries(app.vars).map(([k, v]) => `  ${k}: ${v};`).join("\n") + "\n}" : "");

let source = "tab";
let lastDb = 0;
let polling = false;
const noTab = (e) => e.message === "NO_APP";

function renderSource() {
  $("source").textContent = source === "tab" ? `● Live from the Toolbox tab (${tabHost})` : "○ From the database. Open the Toolbox in a tab for live data.";
  $("source").className = "source " + source;
}

async function poll(force) {
  if (polling || (document.hidden && !force)) return;
  polling = true;
  try {
    let data;
    try {
      data = await ask("state");
      source = "tab";
    } catch (err) {
      if (!noTab(err)) throw err;
      source = "db";
      if (!force && Date.now() - lastDb < 30000) return renderSource(); // the database is asked rarely
      lastDb = Date.now();
      data = await api("/api/companion");
    }
    const before = app && app.client;
    app = data;
    $("banner").hidden = true;
    renderSource();
    renderTop();
    renderNote();
    renderBd();
    renderPages();
    if (before !== app.client) renderCssTab();
    // The client's colours changed: the page's copy follows.
    if (site.useRoot && rootCss() !== site.root) apply();
  } catch (err) {
    app = null;
    showProblem(err);
  } finally {
    polling = false;
  }
}

// ---------- switching client ----------

let clientList = null;
async function fillSwitch() {
  try {
    clientList = await ask("list").catch((err) => (noTab(err) ? api("/api/companion?list=1") : Promise.reject(err)));
  } catch {
    return;
  }
  const select = $("switch");
  select.replaceChildren(new Option("Switch…", ""), new Option("— No client —", "__none__"), ...clientList.map((c) => new Option(c.title || "Untitled", c.id)));
}
$("switch").onfocus = () => !clientList && fillSwitch();
$("switch").onchange = async () => {
  const value = $("switch").value;
  if (!value) return;
  const client = value === "__none__" ? null : value;
  try {
    // Through the open tab when there is one, so it's the app that chooses (and saves) it, like its own switcher.
    await ask("setClient", { client }).catch((err) => (noTab(err) ? api("/api/companion", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client }) }) : Promise.reject(err)));
    $("switch").value = "";
    await poll(true);
  } catch (err) {
    showProblem(err);
  }
};
$("refresh").onclick = () => poll(true);

// ---------- the active client's note and checklist ----------

const SECTION_LABELS = { business: "Business Details", agents: "Agents", neighborhoods: "Neighborhoods", pricepoint: "Client pricepoint", design: "Design" };
const DESIGN_LABELS = { typography: "Typography", summary: "Summary", more: "More" };

/** Every rich-text field of a note, in the order the note shows them. */
function fieldsOf(note) {
  const out = [];
  const add = (label, html) => typeof html === "string" && html.replace(/<[^>]*>/g, "").trim() && out.push({ label, html });
  add("Main notes", note.content);
  for (const [key, label] of Object.entries(SECTION_LABELS)) add(label, note.sections && note.sections[key]);
  for (const [key, label] of Object.entries(DESIGN_LABELS)) add("Design: " + label, note.design && note.design[key]);
  const c = note.compliance;
  if (typeof c === "string") add("Compliance", c);
  else if (c && typeof c === "object") for (const [key, part] of Object.entries(c)) add("Compliance: " + key, part && part.notes);
  return out;
}

/** Marks scripts, styles and event handlers out of note HTML before it goes in the panel. */
function clean(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script, style, iframe, object, embed, link, meta").forEach((n) => n.remove());
  doc.body.querySelectorAll("*").forEach((el) => {
    for (const a of [...el.attributes]) if (/^on/i.test(a.name) || (/^(href|src)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) el.removeAttribute(a.name);
    if (el.tagName === "A") {
      el.target = "_blank";
      el.rel = "noreferrer";
    }
  });
  return doc.body;
}

const struck = (el) => !!el.closest("s, del, strike");
/** The note's highlights, one checklist item each (a highlight can span lines), as the note window lists them. */
function highlightsIn(body) {
  const items = [];
  const byId = new Map();
  let prev = null;
  for (const mark of body.querySelectorAll("mark")) {
    const color = mark.getAttribute("data-color") || "#fde047";
    const id = mark.getAttribute("data-hl");
    const walker = document.createTreeWalker(mark, NodeFilter.SHOW_TEXT);
    let allStruck = true, text = "";
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.nodeValue.trim()) continue;
      text += n.nodeValue;
      if (!struck(n.parentElement)) allStruck = false;
    }
    if (!text.trim()) continue;
    const block = mark.closest("p, li, h1, h2, h3, h4, blockquote") || body;
    let item = id ? byId.get(id) : prev && prev.color === color && prev.el.nextSibling === mark ? prev : null;
    if (item) {
      item.text += (item.block !== block ? "\n" : " … ") + text.trim();
      item.done = item.done && allStruck;
      item.block = block;
    } else {
      item = { text: text.trim(), color, done: allStruck, block, el: mark };
      items.push(item);
      if (id) byId.set(id, item);
    }
    item.el = mark;
    prev = id ? null : item;
  }
  return items;
}

/** A row that copies `copy` when pressed, with an Open link for an address. */
function copyRow(label, value, copy, url) {
  const row = document.createElement("div");
  row.className = "bdline";
  const b = document.createElement("button");
  b.className = "bdcopy";
  b.title = "Copy: " + copy;
  const [k, v, c] = ["k", "v", "c"].map((name) => {
    const s = document.createElement("span");
    s.className = name;
    b.append(s);
    return s;
  });
  k.textContent = label;
  v.textContent = value;
  c.textContent = "Copy";
  b.onclick = async () => {
    c.textContent = (await copyText(copy)) ? "Copied" : "Blocked";
    clearTimeout(b.timer);
    b.timer = setTimeout(() => (c.textContent = "Copy"), 1500);
  };
  row.append(b);
  if (url) {
    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noreferrer";
    a.textContent = "Open";
    a.setAttribute("aria-label", "Open " + label);
    row.append(a);
  }
  return row;
}

// ---------- the active client's briefing document (BD) ----------
// Read-only here: it's filled in from the Tracker (BD on the client's row).

let lastBd;
function renderBd() {
  const bd = app && app.bd;
  const key = JSON.stringify([app && app.client, bd]);
  if (key === lastBd) return; // so a "Copied" isn't wiped by the next refresh
  lastBd = key;
  const box = $("bdRows");
  box.replaceChildren();
  if (!bd || bd.empty) {
    $("bdEmpty").textContent = !app ? "" : bd ? `${bd.client || "This client"}'s BD is empty. Fill it in from the Tracker: press BD on their row.` : app.client ? "This client has no website in the Tracker, so there's no BD." : "No client is open. Pick one with Switch, or start a task in the Tracker.";
    return;
  }
  // Said when the BD belongs to a task's client while no client is open.
  $("bdEmpty").textContent = app.client ? "Click a row to copy it." : `${bd.client}. Click a row to copy it.`;
  const group = (title) => {
    const h = document.createElement("div");
    h.className = "label";
    h.textContent = title;
    box.append(h);
  };
  const line = (label, value, copy, url) => value && box.append(copyRow(label, value, copy, url));
  line("Name", bd.name, bd.name);
  line("Email", bd.email, bd.email);
  if (bd.phones.length) group("Phones");
  for (const p of bd.phones) line((p.label || "Phone") + (p.main && bd.phones.length > 1 ? " · main" : ""), p.number, p.copy);
  if (bd.address) group("Address");
  line("Address", bd.address, bd.address);
  if (bd.links.length) group("Links");
  for (const l of bd.links) line(l.label, l.value, l.value, l.url);
  if (bd.linkNotes) group("Notes for links");
  line("Notes", bd.linkNotes, bd.linkNotes);
}
$("bdEdit").onclick = async () => chrome.tabs.create({ url: (await appUrl()) + "/tracker#wd" });

// ---------- the active client's page copy: SEO and verbiage ----------
// The prompts are here with or without a client; the CSVs are imported in the Tracker (Page copy on the client's row).

let pageKind = "seo";
let lastPages;
function renderPages() {
  const all = (app && app.pages) || [];
  const key = JSON.stringify([app && app.client, pageKind, $("pageFind").value, all]);
  if (key === lastPages) return;
  lastPages = key;
  $("pageKinds").replaceChildren(
    ...all.map((k) => {
      const b = document.createElement("button");
      const n = k.groups.reduce((sum, g) => sum + g.items.length, 0);
      b.textContent = k.label + (n ? " " + n : "");
      b.className = k.kind === pageKind ? "on" : "";
      b.setAttribute("aria-pressed", String(k.kind === pageKind));
      b.onclick = () => ((pageKind = k.kind), renderPages());
      return b;
    }),
  );
  const box = $("pageRows");
  box.replaceChildren();
  const now = all.find((k) => k.kind === pageKind);
  $("pagePrompt").disabled = !now;
  if (!now) return void ($("pageEmpty").textContent = app ? "Reload the Toolbox tab to see page copy here." : "");
  $("pagePrompt").textContent = `Copy ${now.kind === "seo" ? "SEO" : "verbiage"} prompt`;
  const find = $("pageFind").value.trim().toLowerCase();
  let shown = 0;
  for (const g of now.groups) {
    const items = g.items.filter((i) => !find || i.name.toLowerCase().includes(find));
    if (!items.length) continue;
    if (g.group) {
      const h = document.createElement("div");
      h.className = "label";
      h.textContent = g.group;
      box.append(h);
    }
    for (const item of items) {
      shown++;
      const card = document.createElement("div");
      card.className = "pageitem";
      const h = document.createElement("h4");
      h.textContent = item.name;
      card.append(h, ...item.fields.map((f) => copyRow(f.label, f.value, f.value)));
      box.append(card);
    }
  }
  $("pageFind").hidden = !now.groups.length;
  $("pageEmpty").textContent = !now.groups.length ? `No ${now.label} imported yet${app.client ? " for this client" : ". No client is open"}. Copy the prompt, then import the CSV in the Tracker.` : shown ? "" : "No page with that name.";
}
$("pageFind").oninput = renderPages;
$("pagePrompt").onclick = async () => {
  const now = ((app && app.pages) || []).find((k) => k.kind === pageKind);
  if (!now) return;
  const text = $("pagePrompt").textContent;
  $("pagePrompt").textContent = (await copyText(now.prompt)) ? "Copied" : "Copying was blocked";
  setTimeout(() => ($("pagePrompt").textContent = text), 1500);
};
$("pageEdit").onclick = async () => chrome.tabs.create({ url: (await appUrl()) + "/tracker#wd" });

let lastNote = "";
function renderNote() {
  const key = JSON.stringify([app && app.client, app && app.note]);
  if (key === lastNote) return;
  lastNote = key;
  const empty = $("noteEmpty"), list = $("checklist"), box = $("sections");
  list.replaceChildren();
  box.replaceChildren();
  const note = app && app.note;
  if (!app || !app.client) return void (empty.textContent = "No client is open. Pick one with Switch, or press Start on a note in the Toolbox.");
  if (!note) return void (empty.textContent = "That client's note isn't in the database yet.");
  empty.textContent = "";

  const fields = fieldsOf(note);
  const groups = fields.map((f) => ({ ...f, body: clean(f.html) })).map((f) => ({ ...f, items: highlightsIn(f.body) }));
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const done = groups.reduce((n, g) => n + g.items.filter((i) => i.done).length, 0);
  if (total) {
    const head = document.createElement("div");
    head.className = "label";
    head.textContent = `Checklist · ${done}/${total} done`;
    list.append(head);
    for (const g of groups) {
      if (!g.items.length) continue;
      const card = document.createElement("div");
      card.className = "cl";
      card.innerHTML = `<h3><span></span><span>${g.items.filter((i) => i.done).length}/${g.items.length}</span></h3>`;
      card.querySelector("span").textContent = g.label;
      for (const it of g.items) {
        const row = document.createElement("div");
        row.className = "item" + (it.done ? " done" : "");
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = it.done;
        cb.disabled = true; // ticking stays in the note window
        const dot = document.createElement("span");
        dot.className = "dot";
        dot.style.background = it.color;
        const t = document.createElement("span");
        t.className = "t";
        t.textContent = it.text;
        row.append(cb, dot, t);
        card.append(row);
      }
      list.append(card);
    }
  } else {
    const none = document.createElement("div");
    none.className = "note";
    none.textContent = "No highlighted items in this note.";
    list.append(none);
  }

  for (const g of groups) {
    const d = document.createElement("details");
    d.className = "sec";
    const sum = document.createElement("summary");
    sum.textContent = g.label;
    const rich = document.createElement("div");
    rich.className = "rich";
    rich.append(...g.body.childNodes);
    const tools = document.createElement("div");
    tools.className = "tools";
    const copy = document.createElement("button");
    copy.textContent = "Copy text";
    copy.onclick = () => navigator.clipboard.writeText(rich.innerText);
    tools.append(copy);
    d.append(sum, rich, tools);
    box.append(d);
  }

  const links = [...Object.entries(note.links || {}), ...Object.entries(note.sectionLinks || {})].filter(([, v]) => typeof v === "string" && v.trim());
  if (links.length) {
    const d = document.createElement("details");
    d.className = "sec";
    d.innerHTML = "<summary>Links</summary>";
    const ul = document.createElement("ul");
    ul.className = "links";
    for (const [k, v] of links) {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.textContent = k + ": " + v;
      a.href = /^https?:/i.test(v) ? v : "#";
      a.target = "_blank";
      li.append(a);
      ul.append(li);
    }
    d.append(ul);
    box.append(d);
  }
}

// ---------- the page being edited ----------

async function run(func, args = []) {
  if (!tab || !tab.id) throw new Error("Open a website in this window first.");
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func, args });
  return res && res.result;
}

const siteKey = () => `site:${origin}`;
const save = () => chrome.storage.local.set({ [siteKey()]: site });

async function refreshTab() {
  const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
  tab = t && t.url && /^https?:/.test(t.url) ? t : null;
  origin = tab ? new URL(tab.url).origin : "";
  site = blank();
  if (tab) Object.assign(site, (await chrome.storage.local.get(siteKey()))[siteKey()] || {});
  kit = tab ? (await chrome.storage.local.get(kitKey()))[kitKey()] || [] : [];
  pieces = tab ? (await chrome.storage.local.get(piecesKey()))[piecesKey()] || [] : [];
  renderCssTab();
  renderKit();
  renderPieces();
}

function galleryCss() {
  const d = themes.get(template());
  if (!d) return "";
  const edited = site.edits && site.edits.gallery;
  if (edited && edited.css != null) return withColors(edited.css);
  const out = [];
  for (const g of d.groups) for (const x of g.designs) if (site.gallery.includes(x.id) && x.gallery) out.push(withColors(x.gallery.trim()));
  return out.join("\n\n");
}
const finalCss = () => [galleryCss(), site.extra.trim() && "/* My CSS */\n" + site.extra.trim()].filter(Boolean).join("\n\n");

/** The chosen design's CSS for a part, before any color changes ("" when none is chosen). */
function rawPartCss(p) {
  const d = themes.get(template());
  if (!d) return "";
  if (p === "gallery") return d.groups.flatMap((g) => g.designs).filter((x) => site.gallery.includes(x.id) && x.gallery).map((x) => x.gallery.trim()).join("\n\n");
  const design = d.groups.flatMap((g) => g.designs).find((x) => x.id === site[p]);
  return design && design[p] ? [design[p], d.fixes && d.fixes[p]].filter(Boolean).join("\n\n") : "";
}
const editOf = (p) => (site.edits = site.edits || {})[p];

// Where the heading sits over the photo (the same rules as the Sections tool's position picker).
const PLACES = ["top", "middle", "bottom"].flatMap((y) => ["left", "center", "right"].map((x) => ({ x, y })));
const placeLabel = ({ x, y }) => (x === "center" && y === "middle" ? "Center" : y[0].toUpperCase() + y.slice(1) + " " + x);
function placeCss() {
  const pl = site.place;
  if (!pl) return "";
  const vertical = { top: "flex-start", middle: "center", bottom: "flex-end" }[pl.y];
  const side = { left: "margin-left: 0 !important; margin-right: auto !important", center: "margin-left: auto !important; margin-right: auto !important", right: "margin-left: auto !important; margin-right: 0 !important" }[pl.x];
  const producer = template() !== "visionary";
  const column = producer ? ".opening-with-search .center-block { justify-content: " + vertical + " !important; }" : ".opening-search__content { display: flex !important; flex-direction: column; justify-content: " + vertical + " !important; }";
  const stretch = producer ? ".opening-with-search .lp-title-group { width: 100%; max-width: 100% !important; }" : ".opening-search__text-slider { width: 100%; }";
  const hero = ":is(.opening-description, .opening-search__description) .hero-copy.hero-copy:not(#_)";
  return "/* Position: " + placeLabel(pl).toLowerCase() + " */\n" + column + "\n@media (min-width: 993px) { " + stretch + " " + hero + " { width: fit-content; " + side + "; } }";
}
const partCss = (p) => {
  const e = editOf(p);
  const css = e && e.css != null ? withColors(e.css) : withColors(rawPartCss(p));
  return p === "heading" && site.place && css ? css + "\n\n" + placeCss() : css;
};

/** The 3 x 3 grid for where the heading sits; clicking the chosen cell again goes back to the design's own place. */
function renderPlace() {
  const box = $("placeBox");
  box.hidden = part !== "heading";
  if (box.hidden) return;
  const grid = $("placeGrid");
  grid.replaceChildren(
    ...PLACES.map((pl) => {
      const b = document.createElement("button");
      b.type = "button";
      const on = site.place && site.place.x === pl.x && site.place.y === pl.y;
      b.className = "place-cell" + (on ? " on" : "");
      b.title = placeLabel(pl);
      b.setAttribute("aria-pressed", String(!!on));
      b.onclick = () => {
        site.place = on ? null : pl;
        renderPlace();
        renderCode();
        recolor();
      };
      return b;
    }),
  );
  $("placeText").textContent = site.place ? placeLabel(site.place) : "As designed";
}
const partHtml = (p) => {
  const e = editOf(p);
  const data = themes.get(template());
  return e && e.html != null ? e.html : data ? (p === "heading" ? data.headingHtml : data.profileHtml) : "";
};

/** Gives the page the client's palette variables it lacks (see tbFillRoot). Returns how many it added. */
async function fillRoot() {
  const vars = (app && app.vars) || null;
  site.fillVars = vars;
  if (!vars) return 0;
  return (await run(tbFillRoot, [vars])) || 0;
}

async function apply() {
  await fillRoot().catch(() => {});
  site.css = finalCss();
  site.root = site.useRoot ? rootCss() : "";
  try {
    await run(tbApplyStyle, ["toolbox-root", site.root]);
    await run(tbApplyStyle, ["toolbox-css", site.css]);
    say("cssMsg", site.css || site.root ? "Applied to this page." : "", "ok");
  } catch {
    say("cssMsg", "This page can't be edited (browser pages and the web store are off limits).", "bad");
  }
  save();
}

// ---------- changing the colors a design uses ----------

function renderColorsKeep() {
  // After a code edit: refresh the color list without rewriting the textareas.
  renderColors(true);
}
function renderColors(keepCode) {
  if (!keepCode) renderCode();
  const box = $("colorsBox");
  const vars = (app && app.vars) || {};
  // Only the palette's own colors can be used (the brokerage's and the client's); only their opacity may change.
  const allowed = (app && app.colors) || [];
  const usable = new Set(Object.keys(vars).filter((n) => !/^--(global-|text-case)/.test(n) && toHex(vars[n])));
  const used = [];
  for (const m of (editOf(part) && editOf(part).css != null ? editOf(part).css : rawPartCss(part)).matchAll(VAR_RE)) if (usable.has(m[1]) && !used.includes(m[1])) used.push(m[1]);
  box.hidden = !used.length;
  $("copyRow").hidden = part === "gallery" ? !rawPartCss("gallery") : !site[part];
  $("copyHtml").hidden = part === "gallery";
  const at = (hex, o) => (o >= 1 ? hex : hex + Math.round(o * 255).toString(16).padStart(2, "0"));
  $("colorList").replaceChildren(
    ...used.map((name) => {
      const row = document.createElement("div");
      row.className = "crow";
      row.title = "var(" + name + ")";
      const dot = document.createElement("span");
      dot.className = "dot2";
      const text = document.createElement("span");
      text.textContent = name.replace(/^--/, "");
      const select = document.createElement("select");
      select.append(new Option("As designed", ""));
      for (const c of allowed) select.append(new Option(c.hex.toUpperCase() + " · " + (c.names[0] || ""), c.hex.toLowerCase()));
      const range = document.createElement("input");
      range.type = "range";
      range.min = 10;
      range.max = 100;
      range.step = 5;
      const pct = document.createElement("span");
      const sync = () => {
        const v = changesOf()[name];
        select.value = v ? v.slice(0, 7) : "";
        range.hidden = pct.hidden = !v;
        const o = v && v.length === 9 ? Math.round((parseInt(v.slice(7), 16) / 255) * 20) * 5 : 100;
        range.value = o;
        pct.textContent = o + "%";
        dot.style.background = v || toHex(vars[name]);
        text.style.fontWeight = v ? "700" : "400";
        $("resetColors").hidden = !Object.keys(changesOf()).some((n) => used.includes(n));
      };
      select.onchange = () => {
        if (select.value) changesOf()[name] = at(select.value, +range.value / 100 || 1);
        else delete changesOf()[name];
        sync();
        recolor();
      };
      range.oninput = () => {
        changesOf()[name] = at(select.value, +range.value / 100);
        sync();
        recolor();
      };
      sync();
      row.append(dot, text, select, range, pct);
      return row;
    }),
  );
  $("resetColors").hidden = !Object.keys(changesOf()).some((n) => used.includes(n));
}
// ---------- the chosen design's code, editable ----------

function defaultCode(p) {
  const data = themes.get(template());
  return { css: p === "gallery" ? galleryDefault() : rawPartCss(p), html: p === "gallery" || !data ? "" : p === "heading" ? data.headingHtml : data.profileHtml };
}
/** The gallery designs' CSS as chosen, before any edit or color change. */
function galleryDefault() {
  const saved = site.edits && site.edits.gallery;
  if (site.edits) delete site.edits.gallery;
  const css = rawPartCss("gallery");
  if (saved) site.edits.gallery = saved;
  return css;
}
function renderCode() {
  const chosen = part === "gallery" ? site.gallery.length > 0 : !!site[part];
  $("codeBox").hidden = !chosen;
  if (!chosen) return;
  const def = defaultCode(part);
  const e = editOf(part) || {};
  $("codeCss").value = e.css != null ? e.css : def.css;
  $("codeHtml").value = e.html != null ? e.html : def.html;
  $("codeHtmlWrap").hidden = part === "gallery";
  say("codeNote", e.css != null || e.html != null ? "Edited." : "");
}
let codeTyping;
function codeChanged() {
  const def = defaultCode(part);
  const css = $("codeCss").value, html = $("codeHtml").value;
  const e = (site.edits[part] = {});
  if (css !== def.css) e.css = css;
  if (part !== "gallery" && html !== def.html) e.html = html;
  if (e.css == null && e.html == null) delete site.edits[part];
  say("codeNote", e.css != null || e.html != null ? "Edited." : "");
  renderColorsKeep();
  clearTimeout(codeTyping);
  codeTyping = setTimeout(async () => {
    try {
      if (part === "gallery") await apply();
      else if (site.inserts[part]) {
        const ins = site.inserts[part];
        ins.css = partCss(part);
        ins.html = partHtml(part);
        await run(tbApplyStyle, ["toolbox-css-" + part, ins.css]);
        await run(tbInsertHtml, [{ key: part, ...ins }]);
      }
    } catch {
      // page not editable
    }
    save();
  }, 250);
}
$("codeCss").oninput = codeChanged;
$("codeHtml").oninput = codeChanged;
$("resetCode").onclick = () => {
  delete site.edits[part];
  renderCode();
  renderColors();
  codeChanged();
  say("codeNote", "Back to the default.", "ok");
};

// ---------- all the code at once, to and from an AI ----------

const BUNDLE_PARTS = [
  ["GALLERY CSS", "gallery", "css"],
  ["HEADING HTML", "heading", "html"],
  ["HEADING CSS", "heading", "css"],
  ["PROFILE HTML", "profile", "html"],
  ["PROFILE CSS", "profile", "css"],
];
const marker = (name) => "=== " + name + " ===";
const chosenPart = (p) => (p === "gallery" ? site.gallery.length > 0 : !!site[p]);

function bundleText() {
  const out = [
    "Below is the code of one client's website design, in sections. Each section starts with a line like " + marker("HEADING CSS") + ".",
    "Change what I ask for, and give back ALL the sections you were given, in the same order, each starting with its exact marker line. Put your whole answer in ONE code block (or a downloadable file), so nothing is reformatted; include every HTML section in full. Never leave a section empty. Keep the CSS using root variables (var(--...)); don't add colors that aren't variables.",
    "",
  ];
  for (const [name, p, kind] of BUNDLE_PARTS) {
    if (!chosenPart(p)) continue;
    out.push(marker(name), kind === "css" ? partCss(p) : partHtml(p), "");
  }
  return out.join("\n");
}

/**
 * Repairs what a chat window does to code when you copy its rendered text instead of the code block: it turns
 * "#_)" into "#*)" (the underscores become emphasis), and puts "> " in front of lines that follow one starting
 * with ">" (a quote block). Code fences are removed. Returns the fixed text and what was repaired.
 */
function repairAnswer(text) {
  const fixed = [];
  let out = text.replace(/\r\n/g, "\n").split("\n").filter((l) => !/^\s*```\w*\s*$/.test(l)).join("\n");
  if (/:not\(#\*\)/.test(out)) {
    out = out.replace(/:not\(#\*\)/g, ":not(#_)");
    fixed.push("#* back to #_");
  }
  // A run of 3 or more lines that start with ">" is a quote block: the first line may be a real child selector, the rest aren't.
  const lines = out.split("\n");
  let unquoted = 0;
  for (let n = 0; n < lines.length; ) {
    if (!/^\s*>\s?/.test(lines[n])) {
      n++;
      continue;
    }
    let end = n;
    while (end + 1 < lines.length && /^\s*>\s?/.test(lines[end + 1])) end++;
    if (end - n >= 2) {
      for (let m = n + 1; m <= end; m++) {
        lines[m] = lines[m].replace(/^\s*>\s?/, "");
        // A line that starts with :first-child or :last-child was a child selector (> :last-child): the quote mark is its combinator.
        if (/^\s*:(first|last)-child\b/.test(lines[m])) lines[m] = "> " + lines[m].trimStart();
      }
      unquoted += end - n;
    }
    n = end + 1;
  }
  if (unquoted) fixed.push(unquoted + " quoted lines");
  return { text: lines.join("\n"), fixed };
}

/** The sections found in a pasted text: marker name -> code. Empty sections are left out (listed in `empty`). */
function readBundle(raw) {
  const { text, fixed } = repairAnswer(raw);
  const found = {};
  const empty = [];
  const re = /^={3}\s*(GALLERY CSS|HEADING HTML|HEADING CSS|PROFILE HTML|PROFILE CSS)\s*={3}\s*$/gim;
  const marks = [...text.matchAll(re)];
  marks.forEach((m, i) => {
    const body = text.slice(m.index + m[0].length, i + 1 < marks.length ? marks[i + 1].index : text.length).trim();
    if (body) found[m[1].toUpperCase()] = body;
    else empty.push(m[1].toUpperCase());
  });
  Object.defineProperty(found, "_info", { value: { fixed, empty }, enumerable: false });
  return found;
}

/** Saves text as a file in the browser's downloads (a chat may cut a long paste, but takes a file). */
function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const slug = () => (app && app.note && app.note.title ? app.note.title : "client").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "client";
$("bundleDownload").onclick = () => {
  if (!["gallery", "heading", "profile"].some(chosenPart)) return say("bundleMsg", "Pick a design first.", "bad");
  download("toolbox-design-" + slug() + ".txt", bundleText());
  say("bundleMsg", "Downloaded. Attach the file to your AI chat.", "ok");
};
$("bundleFile").onchange = async () => {
  const file = $("bundleFile").files[0];
  if (!file) return;
  $("bundlePaste").value = await file.text();
  $("bundleFile").value = "";
  $("bundleApply").click();
};
$("bundleCopy").onclick = async () => {
  if (!["gallery", "heading", "profile"].some(chosenPart)) return say("bundleMsg", "Pick a design first.", "bad");
  await navigator.clipboard.writeText(bundleText());
  say("bundleMsg", "Copied. Paste it into your AI chat.", "ok");
};
$("bundleApply").onclick = async () => {
  const found = readBundle($("bundlePaste").value);
  const names = Object.keys(found);
  const info = found._info;
  if (!names.length) return say("bundleMsg", "No code found." + (info.empty.length ? " These sections came through empty: " + info.empty.join(", ") + ". Copy from the AI's code block (or ask for a file), not the rendered text." : " Each section needs its === NAME === line."), "bad");
  const put = [];
  for (const [name, p, kind] of BUNDLE_PARTS) {
    if (found[name] == null) continue;
    if (!chosenPart(p)) {
      put.push(name + " skipped (no " + p + " design chosen)");
      continue;
    }
    // Stored as an edit of that part, so Reset to default still brings the design back.
    const edit = (site.edits[p] = site.edits[p] || {});
    edit[kind] = found[name];
    put.push(name);
  }
  const missing = BUNDLE_PARTS.filter(([name, p]) => chosenPart(p) && found[name] == null).map(([name]) => name);
  try {
    if (site.gallery.length) await apply();
    for (const k of Object.keys(site.inserts)) {
      const ins = site.inserts[k];
      ins.css = partCss(k);
      ins.html = partHtml(k);
      await run(tbApplyStyle, ["toolbox-css-" + k, ins.css]);
      await run(tbInsertHtml, [{ key: k, ...ins }]);
    }
  } catch {
    // page not editable
  }
  save();
  renderCode();
  renderColors(true);
  const notes = [];
  if (info.fixed.length) notes.push("Repaired: " + info.fixed.join(", ") + ".");
  if (missing.length) notes.push("Not in the answer, kept as they were: " + missing.join(", ") + (info.empty.length ? " (" + info.empty.join(", ") + " came through empty: copy from the AI's code block or ask for a file)" : "") + ".");
  for (const name of ["GALLERY CSS", "HEADING CSS", "PROFILE CSS"]) {
    const css = found[name];
    if (css && (css.match(/{/g) || []).length !== (css.match(/}/g) || []).length) notes.push(name + " has unbalanced { }: check the end of it.");
  }
  say("bundleMsg", "Applied: " + put.join(", ") + ". " + notes.join(" "), notes.length ? "bad" : "ok");
};

// ---------- asking an AI which designs to use ----------

const textOf = (html) => new DOMParser().parseFromString(html, "text/html").body.innerText.replace(/\n{3,}/g, "\n\n").trim();
/** One line about a design, from the comment at the top of its CSS. */
function describe(css) {
  const m = /^\s*\/\*([\s\S]*?)\*\//.exec(css || "");
  if (!m) return "";
  return m[1].split("\n").map((l) => l.trim()).filter((l, i) => i > 0 && l && !/^(Colors|Root variables|Square corners)/i.test(l)).join(" ").replace(/\s+/g, " ").slice(0, 160);
}
async function aiPrompt() {
  const data = await loadThemes();
  const t = template();
  const notes = app && app.note ? fieldsOf(app.note).map((f) => f.label + ":\n" + textOf(f.html)).join("\n\n").slice(0, 7000) : "(no client is open: write what you know here)";
  const colors = ((app && app.colors) || []).map((c) => c.hex + " (" + c.names.join(", ") + ")").join(", ") || "(no palette saved)";
  const lines = [];
  const vars = (app && app.vars) || {};
  const usable = new Set(Object.keys(vars).filter((n) => !/^--(global-|text-case)/.test(n) && toHex(vars[n])));
  const roles = [...usable].map((n) => n + " = " + toHex(vars[n])).join(", ");
  for (const g of data.groups) {
    if (g.id === "logo") continue;
    for (const d of g.designs) {
      const vars = [...new Set([d.gallery, d.heading, d.profile].filter(Boolean).flatMap((css) => [...css.matchAll(VAR_RE)].map((m) => m[1])))].filter((n) => usable.has(n));
      lines.push(d.id + " | " + (GROUP_LABELS[g.id] || g.id) + " | " + d.name + (describe(d.gallery) ? " | " + describe(d.gallery) : "") + (vars.length ? " | uses: " + vars.join(" ") : ""));
    }
  }
  return "I build luxury real-estate websites on the \"" + t + "\" template. Pick the gallery style menu designs that best fit this client.\n\n" +
    "CLIENT NOTES:\n" + notes + "\n\nCLIENT PALETTE (the only colors allowed): " + colors + "\nThe palette is assigned to these root variables right now: " + (roles || "(none)") + "\n\n" +
    "DESIGNS (id | set | name | description | root variables it uses):\n" + lines.join("\n") + "\n\n" +
    "Choose the 5 best designs for this client, best first. Think about their brand, tone, audience, the palette (avoid designs that put a very dominant color across big surfaces), and any restrictions in the notes. " +
    "Also choose the colors: you may re-assign which palette color each root variable of a design gets (to avoid a dominant color covering big surfaces, to keep text readable, to match the brand). Use ONLY palette hexes from above, never any other color, and only root variables listed for that design; an opacity may be added with @, e.g. #112233@60 for 60%. Leave a variable out to keep it as it is.\n" +
    "Answer with exactly 5 lines in this format and nothing else:\n<id> - <one short reason> | colors: --variable=#HEX, --variable=#HEX@60";
}
$("aiCopy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(await aiPrompt());
    say("aiMsg", "Copied. Paste it into your AI chat.", "ok");
  } catch (err) {
    say("aiMsg", err.message, "bad");
  }
};
$("aiDownload").onclick = async () => {
  try {
    download("toolbox-pick-designs-" + slug() + ".txt", await aiPrompt());
    say("aiMsg", "Downloaded. Attach the file to your AI chat.", "ok");
  } catch (err) {
    say("aiMsg", err.message, "bad");
  }
};
$("aiRead").onclick = async () => {
  const data = await loadThemes().catch(() => null);
  const box = $("aiPicks");
  box.replaceChildren();
  if (!data) return;
  const all = data.groups.flatMap((g) => g.designs.map((d) => ({ d, g: g.id })));
  const found = [];
  for (const line of $("aiAnswer").value.split("\n")) {
    const hit = all.filter((x) => x.g !== "logo" && line.includes(x.d.id)).sort((a, b) => b.d.id.length - a.d.id.length)[0];
    if (hit && !found.some((f) => f.d.id === hit.d.id)) {
      const [reason, colorPart] = line.split(/\|\s*colors?\s*:/i);
      found.push({ ...hit, line: reason.replace(hit.d.id, "").replace(/^[\s\d.\-–—:*|]+/, "").trim(), colors: colorPart ? parseColors(colorPart, hit.d) : {} });
    }
  }
  say("aiMsg", found.length ? "" : "No design ids found in that answer.", found.length ? "" : "bad");
  for (const f of found) {
    const row = document.createElement("div");
    row.className = "pick";
    const b = document.createElement("button");
    b.textContent = "Use";
    b.onclick = () => useDesign(f.d, f.g, data, f.colors);
    const t = document.createElement("span");
    t.innerHTML = "<b></b> <span></span>";
    t.firstChild.textContent = f.d.name;
    t.lastChild.textContent = f.line + (Object.keys(f.colors).length ? " · " + Object.keys(f.colors).length + " color change(s)" : "");
    row.append(b, t);
    box.append(row);
  }
};
/** The color changes in an AI's answer that are allowed: palette colors on root variables the design uses. */
function parseColors(text, design) {
  const allowed = new Set(((app && app.colors) || []).map((c) => c.hex.toLowerCase()));
  const used = new Set([design.gallery, design.heading, design.profile].filter(Boolean).flatMap((css) => [...css.matchAll(VAR_RE)].map((m) => m[1])));
  const out = {};
  for (const m of text.matchAll(/(--[\w-]+)\s*=\s*(#[0-9a-f]{6})(?:\s*@\s*(\d{1,3})\s*%?)?/gi)) {
    const hex = m[2].toLowerCase();
    if (!allowed.has(hex) || !used.has(m[1])) continue;
    const o = m[3] == null ? 1 : Math.min(1, Math.max(0.1, +m[3] / 100));
    out[m[1]] = o >= 1 ? hex : hex + Math.round(o * 255).toString(16).padStart(2, "0");
  }
  return out;
}

/** Selects a design, with its colors, and puts it on the page as the gallery style, the heading and the profile. */
async function useDesign(d, groupId, data, colors) {
  const logos = new Set((data.groups.find((x) => x.id === "logo") || { designs: [] }).designs.map((x) => x.id));
  site.gallery = [...site.gallery.filter((x) => logos.has(x)), d.id];
  delete site.edits.gallery;
  if (d.heading) { site.heading = d.id; delete site.edits.heading; }
  if (d.profile) { site.profile = d.id; delete site.edits.profile; }
  site.colors = { ...(colors || {}) };
  say("aiMsg", "Applying " + d.name + "…");
  await renderCssTab();
  const problems = [];
  try {
    await apply();
    for (const p of ["heading", "profile"]) {
      if (!d[p]) continue;
      const r = await insertPart(p, site.selector[p] || "", site.position[p] || "fill");
      if (!r.ok) problems.push(p + ": " + r.message);
    }
  } catch (err) {
    problems.push(err.message);
  }
  const parts = ["gallery", d.heading && "heading", d.profile && "profile"].filter(Boolean).join(", ");
  say("aiMsg", problems.length ? "Selected " + d.name + ", but: " + problems.join("; ") : "Applied " + d.name + " (" + parts + ")" + (Object.keys(site.colors).length ? " with " + Object.keys(site.colors).length + " color change(s)." : "."), problems.length ? "bad" : "ok");
}

let recoloring;
function recolor() {
  clearTimeout(recoloring);
  recoloring = setTimeout(async () => {
    try {
      if (site.gallery.length) await apply();
      for (const k of Object.keys(site.inserts)) {
        site.inserts[k].css = partCss(k);
        await run(tbApplyStyle, ["toolbox-css-" + k, site.inserts[k].css]);
      }
    } catch {
      // page not editable
    }
    save();
  }, 120);
}
$("resetColors").onclick = () => {
  site.colors = {};
  renderColors();
  recolor();
};
$("copyHtml").onclick = () => {
  const data = themes.get(template());
  if (!data) return;
  navigator.clipboard.writeText(partHtml(part));
  say("cssMsg", "HTML copied.", "ok");
};
$("copyPartCss").onclick = () => {
  navigator.clipboard.writeText(part === "gallery" ? finalCss() : partCss(part));
  say("cssMsg", "CSS copied.", "ok");
};

// ---------- the CSS tab ----------

async function loadThemes() {
  const t = template();
  if (themes.has(t)) return themes.get(t);
  const data = await api("/api/companion/themes?template=" + encodeURIComponent(t));
  themes.set(t, data);
  return data;
}

/** Says whether the page has the opening the heading goes into (found by its element id). */
async function renderDetect() {
  const box = $("detect");
  if (part !== "heading") return (box.textContent = "");
  const o = OPENING[template()];
  try {
    const r = await run(tbDetect, [o.elId, o.fallback, o.selector]);
    if (!r || !r.found) return say("detect", "Not found on this page: " + o.label + ". Use Pick to choose where it goes.", "bad");
    say("detect", "Found: " + o.label + (r.by === "id" ? "" : " (by its markup)") + (r.hasDescription ? "" : ". It has no description yet, so one is added."), "ok");
  } catch {
    say("detect", "");
  }
}

async function renderCssTab() {
  $("template").value = template();
  $("reapply").checked = !!site.reapply;
  $("useRoot").checked = !!site.useRoot;
  $("extra").value = site.extra || "";
  document.querySelectorAll("#parts button").forEach((b) => b.classList.toggle("on", b.dataset.part === part));
  $("insertBox").hidden = part === "gallery";
  renderDetect();
  renderPlace();
  if (part !== "gallery") {
    $("selector").value = site.selector[part] || "";
    {
      const d = DEFAULT_TARGET[part][template()];
      $("selector").placeholder = d.scaffold ? `Empty = a new ${d.scaffold} section after the opening` : `Empty = the page's opening (${d.selector})`;
    }
    $("position").value = site.position[part] || "fill";
  }
  const box = $("designs");
  let data;
  try {
    box.textContent = "Loading designs…";
    data = await loadThemes();
  } catch (err) {
    box.textContent = "";
    return showProblem(err);
  }
  box.replaceChildren();
  for (const g of data.groups) {
    const list = g.designs.filter((d) => (part === "gallery" ? d.gallery : d[part]));
    if (!list.length) continue;
    const h = document.createElement("h4");
    h.textContent = GROUP_LABELS[g.id] || g.id;
    box.append(h);
    for (const d of list) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      const stack = part === "gallery" && g.id === "logo"; // logo add-ons stack on a style; everything else replaces
      input.type = stack ? "checkbox" : "radio";
      input.name = stack ? "" : part === "gallery" ? "gsm" : "design";
      input.checked = part === "gallery" ? site.gallery.includes(d.id) : site[part] === d.id;
      input.onchange = () => {
        if (part === "gallery") {
          const logos = new Set((data.groups.find((x) => x.id === "logo") || { designs: [] }).designs.map((x) => x.id));
          site.gallery = stack ? (input.checked ? [...site.gallery, d.id] : site.gallery.filter((x) => x !== d.id)) : [...site.gallery.filter((x) => logos.has(x)), d.id];
        }
        else site[part] = d.id;
        delete (site.edits = site.edits || {})[part];
        renderColors();
        part === "gallery" ? apply() : save();
      };
      label.append(input, d.name);
      box.append(label);
    }
  }
  if (!box.children.length) box.textContent = "No designs for this part in this template.";
  renderColors();
}

$("parts").onclick = (e) => {
  if (!e.target.dataset.part) return;
  part = e.target.dataset.part;
  say("insertMsg", "");
  renderCssTab();
};
$("template").onchange = async () => {
  site.template = $("template").value;
  site.gallery = [];
  site.heading = site.profile = null;
  await renderCssTab();
  apply();
};
$("reapply").onchange = () => {
  site.reapply = $("reapply").checked;
  save();
};
$("useRoot").onchange = () => {
  site.useRoot = $("useRoot").checked;
  apply();
};
let typing;
$("extra").oninput = () => {
  site.extra = $("extra").value;
  clearTimeout(typing);
  typing = setTimeout(apply, 150);
};
$("copyRoot").onclick = () => navigator.clipboard.writeText(rootCss());
$("copyCss").onclick = async () => {
  await navigator.clipboard.writeText(finalCss());
  say("cssMsg", "Copied.", "ok");
};
$("clear").onclick = async () => {
  try {
    await run(tbApplyStyle, ["toolbox-root", ""]);
    await run(tbApplyStyle, ["toolbox-css", ""]);
    for (const k of Object.keys(site.inserts)) {
      await run(tbRemoveInsert, [k]);
      await run(tbApplyStyle, ["toolbox-css-" + k, ""]);
    }
  } catch {
    // page not editable
  }
  site = Object.assign(blank(), { template: site.template, reapply: site.reapply });
  await save();
  renderCssTab();
  say("cssMsg", "Page cleared.", "ok");
};

// ---------- heading / profile: HTML + CSS put on the page ----------

$("pick").onclick = async () => {
  try {
    await run(tbPick);
    say("insertMsg", "Click the element on the page…");
  } catch (err) {
    say("insertMsg", err.message, "bad");
  }
};
chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === "picked" && msg.selector) {
    $("selector").value = msg.selector;
    site.selector[part] = msg.selector;
    say("insertMsg", "Picked.", "ok");
    save();
  }
});
$("selector").oninput = () => (site.selector[part] = $("selector").value);
$("position").onchange = () => (site.position[part] = $("position").value);

/** Puts the chosen heading or profile on the page, where the Selector box says (or the template's default). */
async function insertPart(p, typed, position) {
  const data = themes.get(template());
  const design = data && data.groups.flatMap((g) => g.designs).find((d) => d.id === site[p]);
  if (!design) return { ok: false, message: "Pick a design first." };
  const fallback = DEFAULT_TARGET[p][template()];
  const selector = typed || fallback.selector;
  const scaffold = typed ? undefined : fallback.scaffold;
  const ins = { html: partHtml(p), css: partCss(p), selector, position: scaffold || p === "heading" ? "fill" : position, scaffold, hide: p === "heading" && !typed ? OWN_TITLE[template()] : undefined, ...(p === "heading" && !typed ? OPENING[template()] : {}) };
  await fillRoot();
  await run(tbApplyStyle, ["toolbox-css-" + p, ins.css]);
  const result = await run(tbInsertHtml, [{ key: p, ...ins }]);
  if (!result || !result.ok) return { ok: false, message: (result && result.message) || "Couldn't insert it." };
  site.inserts[p] = ins;
  save();
  return { ok: true };
}
$("insert").onclick = async () => {
  try {
    const r = await insertPart(part, $("selector").value.trim(), $("position").value);
    say("insertMsg", r.ok ? "Inserted. Its CSS includes the site fixes it needs." : r.message, r.ok ? "ok" : "bad");
  } catch (err) {
    say("insertMsg", err.message, "bad");
  }
};
$("remove").onclick = async () => {
  try {
    await run(tbRemoveInsert, [part]);
    await run(tbApplyStyle, ["toolbox-css-" + part, ""]);
  } catch {
    // page not editable
  }
  delete site.inserts[part];
  say("insertMsg", "Removed.", "ok");
  save();
};

// ---------- pick an element: HTML + CSS for an AI ----------

let kit = [];
let last = null; // the element picked last: { name, selector, c }
const kitKey = () => `kit:${origin}`;
const saveKit = () => chrome.storage.local.set({ [kitKey()]: kit });

/** Copies text; true when it worked (the panel isn't focused right after a click on the page). */
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;left:-9999px";
    document.body.append(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      // not allowed
    }
    ta.remove();
    return ok;
  }
}

/** Reads the element; stylesheets the page keeps from scripts (other sites' CSS) are fetched here, where the extension may. */
async function captureOf(selector) {
  let c = await run(tbCapture, [selector, []]);
  if (c && c.ok && c.blocked && c.blocked.length) {
    const extra = [];
    for (const href of c.blocked) {
      try {
        const r = await fetch(href);
        if (r.ok) extra.push({ href, text: await r.text() });
      } catch {
        // unreachable stylesheet: skipped
      }
    }
    if (extra.length) c = await run(tbCapture, [selector, extra]);
  }
  if (!c) throw new Error("Couldn't read the page. Reload it and try again.");
  return c;
}

const nameOf = (selector) => (selector.split(">").pop().trim().replace(/:nth-child\(\d+\)/g, "").split(".").filter(Boolean).slice(0, 2).join(" ").replace(/^#/, "") || "element").slice(0, 40);
const sizeOf = (c) => `${c.html.length.toLocaleString()} characters of HTML, ${c.css.length.toLocaleString()} of CSS, ${c.tags} tags, ${c.size} px`;

/** One element as text for an AI. */
function elementText(name, c) {
  return [
    `=== ELEMENT: ${name} ===`,
    `Page: ${c.page}`,
    `Selector: ${c.selector}`,
    c.elId ? `Element id (data-el-id): ${c.elId}` : "",
    `Size now: ${c.size} px   Inside: <${c.parent || "body"}>`,
    c.notes.length ? "Notes: " + c.notes.join(" ") : "",
    "",
    "--- HTML ---",
    c.html,
    "",
    "--- CSS (every rule on the page that styles it or anything inside it) ---",
    c.css || "/* no matching rules found */",
    c.vars ? "\n--- CSS VARIABLES THESE RULES USE ---\n:root {\n" + c.vars + "\n}" : "",
    "",
    "--- HOW IT LOOKS NOW (computed on the element) ---",
    c.look,
    c.blocked && c.blocked.length ? "\n/* Could not read these stylesheets (blocked by the site): " + c.blocked.join(", ") + " */" : "",
  ].filter((x, i, a) => x !== "" || a[i - 1] !== "").join("\n");
}

const RULES = [
  "Rules for any CSS you write:",
  "- No border-radius on any container (cards, boxes, images, sections). Only buttons may have it.",
  "- Write it as an injection: it loads after the site's own CSS, so scope every rule with the selectors given here and use !important only where the site's rule would win otherwise.",
  "- Keep the HTML structure and class names; change only what the design needs.",
  "- Use the CSS variables given here for colours instead of fixed hex values where you can.",
];

function showPicked() {
  const c = last.c;
  $("pickResult").hidden = false;
  $("pickSel").textContent = c.selector;
  $("pickInfo").textContent = sizeOf(c) + (c.css.length + c.html.length > 60000 ? ". Long: use Download file." : "");
  $("pickHtml").value = c.html;
  $("pickCss").value = c.css + (c.vars ? "\n\n:root {\n" + c.vars + "\n}" : "");
}

async function takePick(selector, kind) {
  const msgId = kind === "kit" ? "kitMsg" : "pickMsg";
  if (!selector) return say(msgId, "Cancelled.");
  say(msgId, "Reading the element…");
  try {
    const c = await captureOf(selector);
    if (!c.ok) return say(msgId, c.message, "bad");
    if (kind === "kit") {
      kit.push({ name: nameOf(selector), selector, c });
      await saveKit();
      renderKit();
      say(msgId, "Added: " + sizeOf(c) + ".", "ok");
      return;
    }
    last = { name: nameOf(selector), selector, c };
    showPicked();
    const ok = await copyText(elementText(last.name, c));
    say(msgId, ok ? "Copied HTML + CSS." : "Picked. Press Copy HTML + CSS (the browser blocked the automatic copy).", ok ? "ok" : "");
  } catch (err) {
    say(msgId, err.message, "bad");
  }
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg && (msg.type === "pick-one" || msg.type === "pick-kit")) takePick(msg.selector, msg.type === "pick-kit" ? "kit" : "one");
});
$("pickOne").onclick = async () => {
  try {
    await run(tbPick, ["pick-one"]);
    say("pickMsg", "Click the element on the page…");
  } catch (err) {
    say("pickMsg", err.message, "bad");
  }
};
const flash = async (id, text, what) => say(id, (await copyText(text)) ? "Copied " + what + "." : "The browser blocked copying. Use Download file.", "ok");
$("pickCopyAll").onclick = () => last && flash("pickMsg", elementText(last.name, last.c), "HTML + CSS");
$("pickCopyHtml").onclick = () => last && flash("pickMsg", last.c.html, "HTML");
$("pickCopyCss").onclick = () => last && flash("pickMsg", $("pickCss").value, "CSS");
$("pickDownload").onclick = () => last && download("element-" + last.name.replace(/\W+/g, "-") + ".txt", elementText(last.name, last.c));
$("pickToKit").onclick = async () => {
  if (!last) return;
  kit.push({ ...last });
  await saveKit();
  renderKit();
  say("pickMsg", "Added to the homepage kit (CSS tab).", "ok");
};

// The panel has the keyboard while you pick (its button was just clicked), so it passes the picker's keys on.
document.addEventListener("keydown", (e) => {
  if (!/^(Escape|ArrowUp|ArrowDown)$/.test(e.key) || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || e.target.isContentEditable) return;
  if (tab) run(tbPickKey, [e.key]).catch(() => {});
});

// ---------- rules: the text of any website, into the client's note ----------

let picked = null; // what tbReadText returned, with the tab it came from
let pickingIn = null;

chrome.storage.local.get("textTarget").then(({ textTarget }) => textTarget && ($("textTarget").value = textTarget));
$("textTarget").onchange = () => chrome.storage.local.set({ textTarget: $("textTarget").value });

$("textPick").onclick = async () => {
  $("textFrame").hidden = true;
  try {
    await run(tbPick, ["pick-text"]);
    pickingIn = tab.id;
    say("textMsg", "Click the part of the page you want…");
  } catch (err) {
    say("textMsg", err.message, "bad");
  }
};
chrome.runtime.onMessage.addListener((msg, sender) => {
  // Every window's panel hears this: only the one that asked answers.
  if (!msg || msg.type !== "pick-text" || !sender.tab || sender.tab.id !== pickingIn) return;
  pickingIn = null;
  if (msg.selector) readText(sender.tab.id, 0);
  else say("textMsg", "Cancelled.");
});

let reading = false;
async function readText(tabId, step) {
  if (reading) return;
  reading = true;
  say("textMsg", "Reading… A long page takes a few seconds.");
  let res;
  try {
    [res] = await chrome.scripting.executeScript({ target: { tabId }, func: tbReadText, args: [step] });
  } catch {
    res = null;
  } finally {
    reading = false;
  }
  const r = (res && res.result) || { ok: false, message: "Couldn't read the page. Reload it and pick again." };
  if (!r.ok) return say("textMsg", r.message, "bad");
  $("textFrame").hidden = !r.frame;
  $("textFrame").onclick = () => chrome.tabs.create({ url: r.frame });
  if (!r.full) {
    if (!step) $("textResult").hidden = true;
    if (r.pdf) return say("textMsg", "Chrome doesn't let extensions read PDFs. Take a screenshot of it and paste that into the note: its text is added there.", "bad");
    if (r.frame) return say("textMsg", "That part is another page shown inside this one. Open it in its own tab and pick there.", "bad");
    return say("textMsg", "There's no text in that element. If the words are in a picture, paste a screenshot of it into the note instead.", "bad");
  }
  picked = { ...r, tabId };
  // Everything picked is folded away: show it rather than an empty box.
  $("textHidden").checked = !r.html;
  $("textHiddenRow").hidden = !r.hidden;
  $("textHiddenText").textContent = `Include text folded away on the page (${r.hidden.toLocaleString()} words)`;
  $("textBigger").disabled = !r.bigger;
  $("textSmaller").disabled = !r.smaller;
  $("textResult").hidden = false;
  if (r.partial) say("textMsg", "Part of this page didn't load, so some text may be missing. Pick it again.", "bad");
  else if (r.closed) say("textMsg", `${r.closed === 1 ? "A toggle is" : r.closed + " toggles are"} closed on the page. Open what you need and pick again to include it.`);
  else say("textMsg", "");
  say("textAdded", "");
  showText();
}

const ROMAN = { i: 1, v: 5, x: 10, l: 50, c: 100 };
const romanToNumber = (s) => [...s].reduce((sum, c, i) => sum + (ROMAN[c] < (ROMAN[s[i + 1]] || 0) ? -ROMAN[c] : ROMAN[c]), 0);

/** Makes real lists of the loose items tbReadText gives, from the marker each one had ("1.", "b.", "•"). */
function joinLists(body) {
  for (const first of body.querySelectorAll("div[data-m]")) {
    if (!body.contains(first)) continue; // joined to the one before it already
    const kind = (el) => (/^\d/.test(el.dataset.m) ? "1" : /^[a-z]/i.test(el.dataset.m) ? "a" : "•");
    const items = [first];
    for (let next = first.nextElementSibling; next && next.matches("div[data-m]") && kind(next) === kind(first); next = next.nextElementSibling) {
      // "1." again is a new list.
      if (kind(first) !== "•" && /^[1a][.)]$/i.test(next.dataset.m)) break;
      items.push(next);
    }
    const mark = first.dataset.m.replace(/[.)]$/, "");
    const list = body.ownerDocument.createElement(kind(first) === "•" ? "ul" : "ol");
    if (kind(first) === "1") list.start = +mark;
    if (kind(first) === "a") {
      const low = mark.toLowerCase();
      // "i." starts a roman list, unless "j." comes next.
      const roman = /^[ivxlc]+$/.test(low) && (low.length > 1 || (low === "i" && !(items[1] && /^j/i.test(items[1].dataset.m))));
      list.type = roman ? (mark === low ? "i" : "I") : mark === low ? "a" : "A";
      list.start = roman ? romanToNumber(low) : [...low].reduce((n, c) => n * 26 + c.charCodeAt(0) - 96, 0);
    }
    if (list.start === 1) list.removeAttribute("start");
    first.before(list);
    for (const item of items) {
      const li = body.ownerDocument.createElement("li");
      li.append(...item.childNodes);
      item.remove();
      list.append(li);
    }
  }
  return body;
}

function showText() {
  $("textBox").replaceChildren(...joinLists(clean($("textHidden").checked ? picked.full : picked.html)).childNodes);
  $("textBox").scrollTop = 0;
  countWords();
}
const countWords = () => say("textInfo", ($("textBox").innerText.match(/\S+/g) || []).length.toLocaleString() + " words from " + new URL(picked.page).host);
$("textHidden").onchange = showText;
$("textBox").oninput = countWords;
$("textBigger").onclick = () => readText(picked.tabId, 1);
$("textSmaller").onclick = () => readText(picked.tabId, -1);

/** The box as plain note HTML: only the formatting a note has, whatever was typed or pasted in. */
function noteHtml(node) {
  if (node.nodeType === 3) return node.nodeValue.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  if (node.nodeType !== 1) return "";
  const inside = [...node.childNodes].map(noteHtml).join("");
  const name = { B: "strong", I: "em", DIV: "p" }[node.tagName] || node.tagName.toLowerCase();
  if (name === "br") return "<br>";
  if (name === "a") return /^(https?|mailto|tel):/i.test(node.href) ? `<a href="${node.href.replace(/"/g, "%22")}">${inside}</a>` : inside;
  if (name === "ol") return `<ol${node.start > 1 ? ` start="${node.start}"` : ""}${/^[aAiI]$/.test(node.type) ? ` type="${node.type}"` : ""}>${inside}</ol>`;
  return /^(p|h1|h2|h3|ul|li|blockquote|strong|em|s)$/.test(name) ? `<${name}>${inside}</${name}>` : inside;
}

$("textAdd").onclick = async () => {
  if (!$("textBox").innerText.trim()) return say("textAdded", "There's no text to add.", "bad");
  if (!app || !app.client) return say("textAdded", "No client is open. Choose one with Switch at the top, then press Add again.", "bad");
  const client = app.client;
  const name = (app.note && app.note.title) || "the note";
  const select = $("textTarget");
  const where = select.selectedOptions[0].textContent;
  $("textAdd").disabled = true;
  say("textAdded", "Adding…");
  try {
    const html = [...$("textBox").childNodes].map(noteHtml).join("");
    const { added } = await ask("addToNote", { client, target: select.value, html, link: $("textLink").checked ? picked.page : "" });
    say("textAdded", added ? `Added to ${name}: ${where}.` : `This text is already in ${name}: ${where}.`, "ok");
    poll(true);
  } catch (err) {
    const text = noTab(err)
      ? "Open the Toolbox in a tab, then press Add again. Your text stays here."
      : /^Unknown request/.test(err.message)
        ? "The Toolbox in your tab is an older version. Reload that tab, then press Add again."
        : err.message;
    say("textAdded", text, "bad");
  } finally {
    $("textAdd").disabled = false;
  }
};
$("textCopy").onclick = async () => say("textAdded", (await copyText($("textBox").innerText)) ? "Copied." : "The browser blocked copying.", "ok");

// ---------- homepage kit: every part you theme, in one file ----------

function renderKit() {
  const box = $("kitList");
  box.textContent = "";
  kit.forEach((item, i) => {
    const row = document.createElement("div");
    row.className = "kititem";
    const head = document.createElement("div");
    head.className = "kh";
    const name = document.createElement("input");
    name.value = item.name;
    name.oninput = () => {
      item.name = name.value;
      saveKit();
    };
    const del = document.createElement("button");
    del.textContent = "✕";
    del.title = "Remove from the kit";
    del.onclick = () => {
      kit.splice(i, 1);
      saveKit();
      renderKit();
    };
    head.append(name, del);
    const sub = document.createElement("div");
    sub.className = "ks";
    sub.textContent = item.selector + " · " + item.c.html.length.toLocaleString() + " HTML, " + item.c.css.length.toLocaleString() + " CSS";
    row.append(head, sub);
    box.append(row);
  });
  if (!kit.length) box.innerHTML = '<div class="note">Nothing yet. Add the opening, gallery, profile…</div>';
}

function kitText() {
  const vars = app && app.vars ? ":root {\n" + Object.entries(app.vars).map(([k, v]) => `  ${k}: ${v};`).join("\n") + "\n}" : "";
  const when = new Date().toISOString().slice(0, 10);
  return [
    `HOMEPAGE KIT: ${origin}  (${when})`,
    "",
    "Each ELEMENT below is a part of this site's homepage: its HTML, then every CSS rule that styles it.",
    "Task: write CSS injections (one block per element, scoped with that element's selector) that restyle all of them as ONE matching theme.",
    ...RULES,
    "",
    "OUTPUT: the answer is too long for the chat. Do NOT paste CSS or HTML in your reply. Create exactly ONE file named theme-injection.txt (use your file/artifact tools) and put everything in it, in this exact layout:",
    "",
    "=== CSS: <element name exactly as listed under Elements> ===",
    "(the injection CSS for that element only)",
    "=== CSS: <next element name> ===",
    "...",
    "=== CSS: variables ===   (optional: shared :root variables, if you add any)",
    "=== HTML: <element name> ===   (ONLY for an element whose HTML must change: give the full new HTML)",
    "",
    "One block per element, every element listed, no text outside the blocks, no code fences. In the chat, reply with only one line saying the file is ready. If you cannot create a file, say so and do one element per reply in the same === CSS: name === layout.",
    vars ? "\nClient colours:\n" + vars : "",
    "",
    "Elements: " + kit.map((k) => k.name).join(", "),
    "",
    ...kit.map((k) => elementText(k.name, k.c) + "\n"),
  ].join("\n");
}

$("kitAdd").onclick = async () => {
  try {
    await run(tbPick, ["pick-kit"]);
    say("kitMsg", "Click an element on the page…");
  } catch (err) {
    say("kitMsg", err.message, "bad");
  }
};
/** The official LP element names (data-el-id -> [name, template]), from the Toolbox's server; kept a day. */
async function lpElements() {
  const got = (await chrome.storage.local.get("lpElements")).lpElements;
  if (got && Date.now() - got.at < 864e5) return got.map;
  try {
    const map = await api("/api/audit/elements");
    await chrome.storage.local.set({ lpElements: { at: Date.now(), map } });
    return map;
  } catch {
    return got ? got.map : null;
  }
}

let scanned = [];
$("scanBtn").onclick = async () => {
  say("scanMsg", "Scanning…");
  try {
    scanned = (await run(tbScan)) || [];
  } catch (err) {
    return say("scanMsg", err.message, "bad");
  }
  const box = $("scanList");
  box.textContent = "";
  const map = await lpElements();
  for (const it of scanned) {
    if (!it.elId && it.name) continue;
    const k = map && map[it.elId];
    it.lp = !!k || it.lp;
    it.template = k ? k[1] : "";
    it.name = k ? k[0] : it.name || (it.text ? "Section: " + it.text : "Unnamed section");
  }
  const seen = {};
  const total = {};
  scanned.forEach((it) => (total[it.name] = (total[it.name] || 0) + 1));
  scanned.forEach((it) => {
    if (total[it.name] > 1 && !/ \d+$/.test(it.name)) it.name += " " + (seen[it.name] = (seen[it.name] || 0) + 1);
  });
  scanned.sort((a, b) => a.top - b.top);
  scanned.forEach((it, i) => {
    const lab = document.createElement("label");
    lab.style.paddingLeft = 8 + it.depth * 14 + "px";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.dataset.i = i;
    if (kit.some((k) => k.selector === it.selector)) cb.disabled = true;
    const t = document.createElement("span");
    t.innerHTML = "<b></b> <span class='muted'></span>";
    t.firstChild.textContent = it.name;
    if (!it.lp) t.firstChild.style.fontWeight = "400";
    t.lastChild.textContent = (it.template ? it.template + " · " : "") + (it.text ? "“" + it.text + "” " : "") + it.size;
    lab.append(cb, t);
    box.append(lab);
  });
  $("scanBox").hidden = !scanned.length;
  $("scanAll").checked = false;
  say("scanMsg", scanned.length ? scanned.length + " blocks found (top to bottom)" + (map ? "." : ", but the LP element names couldn't be loaded (open the Toolbox and sign in).") + " Tick the ones you theme." : "Nothing found on this page.", scanned.length ? "ok" : "bad");
};
$("scanAll").onchange = () => $("scanList").querySelectorAll("input:not(:disabled)").forEach((c) => (c.checked = $("scanAll").checked));
$("scanAdd").onclick = async () => {
  const picked = [...$("scanList").querySelectorAll("input:checked")].map((c) => scanned[+c.dataset.i]);
  if (!picked.length) return say("scanMsg", "Tick at least one.", "bad");
  let n = 0;
  for (const it of picked) {
    say("scanMsg", `Reading ${++n} of ${picked.length}…`);
    try {
      const c = await captureOf(it.selector);
      if (c.ok) kit.push({ name: it.name.replace(/^Other: /, ""), selector: it.selector, c });
    } catch {
      // skipped
    }
  }
  await saveKit();
  renderKit();
  picked.forEach((it) => {
    const box = $("scanList").querySelector(`input[data-i="${scanned.indexOf(it)}"]`);
    if (box) {
      box.checked = false;
      box.disabled = true;
    }
  });
  say("scanMsg", "Added " + picked.length + " to the kit.", "ok");
};
$("kitCopy").onclick = () => (kit.length ? flash("kitMsg", kitText(), "the whole kit") : say("kitMsg", "Add an element first.", "bad"));
$("kitDownload").onclick = () => {
  if (!kit.length) return say("kitMsg", "Add an element first.", "bad");
  download("homepage-kit-" + (origin.replace(/^https?:\/\//, "").replace(/\W+/g, "-") || "site") + ".txt", kitText());
};
$("kitClear").onclick = async () => {
  kit = [];
  await saveKit();
  renderKit();
  say("kitMsg", "Kit cleared.", "ok");
};
$("kitReread").onclick = async () => {
  say("kitMsg", "Reading again…");
  let failed = 0;
  for (const item of kit) {
    try {
      const c = await captureOf(item.selector);
      if (c.ok) item.c = c;
      else failed++;
    } catch {
      failed++;
    }
  }
  await saveKit();
  renderKit();
  say("kitMsg", failed ? failed + " element(s) not on this page, kept as before." : "Updated.", failed ? "bad" : "ok");
};

// ---------- the AI's one-file answer: split, test, copy one element's CSS ----------

let pieces = []; // { kind: "CSS" | "HTML", name, text, on }
const piecesKey = () => `kitout:${origin}`;
const savePieces = () => chrome.storage.local.set({ [piecesKey()]: pieces.map((p) => ({ ...p, on: false })) });
const styleId = (i) => "toolbox-kit-" + i;

function splitAnswer(raw) {
  const { text } = repairAnswer(raw);
  const marks = [...text.matchAll(/^={3}\s*(CSS|HTML)\s*:\s*(.+?)\s*={3}\s*$/gim)];
  return marks
    .map((m, i) => ({ kind: m[1].toUpperCase(), name: m[2].trim(), text: text.slice(m.index + m[0].length, i + 1 < marks.length ? marks[i + 1].index : text.length).trim(), on: false }))
    .filter((p) => p.text);
}

async function setTest(i, on) {
  const p = pieces[i];
  if (!p || p.kind !== "CSS") return;
  try {
    await run(tbApplyStyle, [styleId(i), on ? p.text : ""]);
    p.on = on;
  } catch (err) {
    p.on = false;
    say("outMsg", err.message, "bad");
  }
  renderPieces();
}

function renderPieces() {
  const box = $("outList");
  box.textContent = "";
  pieces.forEach((p, i) => {
    const row = document.createElement("div");
    row.className = "kititem";
    const head = document.createElement("div");
    head.className = "kh";
    const label = document.createElement("b");
    label.textContent = p.kind + ": " + p.name;
    label.style.flex = "1";
    head.append(label);
    if (p.kind === "CSS") {
      const t = document.createElement("label");
      t.className = "check";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = p.on;
      cb.onchange = () => setTest(i, cb.checked);
      t.append(cb, "Test");
      head.append(t);
    }
    const copy = document.createElement("button");
    copy.textContent = "Copy";
    copy.onclick = async () => say("outMsg", (await copyText(p.text)) ? "Copied " + p.kind + ": " + p.name + "." : "The browser blocked copying.", "ok");
    const del = document.createElement("button");
    del.textContent = "✕";
    del.onclick = async () => {
      await run(tbApplyStyle, [styleId(i), ""]).catch(() => {});
      pieces.splice(i, 1);
      savePieces();
      renderPieces();
    };
    head.append(copy, del);
    const sub = document.createElement("div");
    sub.className = "ks";
    sub.textContent = p.text.length.toLocaleString() + " characters";
    row.append(head, sub);
    box.append(row);
  });
}

$("outApply").onclick = async () => {
  const found = splitAnswer($("outPaste").value);
  if (!found.length) return say("outMsg", "No \"=== CSS: name ===\" blocks found in that text.", "bad");
  for (let i = 0; i < pieces.length; i++) await run(tbApplyStyle, [styleId(i), ""]).catch(() => {});
  pieces = found;
  $("outPaste").value = "";
  await savePieces();
  renderPieces();
  say("outMsg", "Split into " + found.length + " part(s). Tick Test to try one on the page, Copy to take it.", "ok");
};
$("outFile").onchange = async (e) => {
  const f = e.target.files[0];
  if (f) $("outPaste").value = await f.text();
  e.target.value = "";
  if ($("outPaste").value) $("outApply").onclick();
};
$("outAll").onclick = async () => {
  for (let i = 0; i < pieces.length; i++) if (pieces[i].kind === "CSS") await setTest(i, true);
};
$("outNone").onclick = async () => {
  for (let i = 0; i < pieces.length; i++) if (pieces[i].on) await setTest(i, false);
};
$("outCopyAll").onclick = async () => {
  const css = pieces.filter((p) => p.kind === "CSS").map((p) => "/* " + p.name + " */\n" + p.text).join("\n\n");
  say("outMsg", css ? ((await copyText(css)) ? "Copied all the CSS." : "The browser blocked copying.") : "No CSS yet.", css ? "ok" : "bad");
};

document.querySelector(".tabs").onclick = (e) => {
  const name = e.target.dataset && e.target.dataset.tab;
  if (!name) return;
  document.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("on", b === e.target));
  $("tab-css").hidden = name !== "css";
  $("tab-notes").hidden = name !== "notes";
  $("tab-bd").hidden = name !== "bd";
  $("tab-pages").hidden = name !== "pages";
  $("tab-pick").hidden = name !== "pick";
  $("tab-rules").hidden = name !== "rules";
};

// ---------- start ----------

chrome.tabs.onActivated.addListener(() => (refreshTab(), poll()));
chrome.tabs.onUpdated.addListener((_id, change, updated) => {
  if (updated.active && change.status === "complete") refreshTab();
});
chrome.windows.onFocusChanged.addListener(refreshTab);
setInterval(renderTimer, 250);
setInterval(() => poll(), 1500);
document.addEventListener("visibilitychange", () => !document.hidden && poll());
window.addEventListener("focus", () => poll());
refreshTab();
poll(true);
