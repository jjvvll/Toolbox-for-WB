// Splits a page's LP elements into their HTML and the CSS that styles them. Runs in the browser.
//
// This is SingleFile's idea, simplified: SingleFile loads a page, collects every stylesheet (links,
// <style> blocks, @imports), rewrites URLs to absolute, drops the CSS rules nothing on the page
// uses, then inlines the rest. Here the same steps run per element instead of per page:
// a rule is kept when it matches the element, something inside it, or the page's <html> / <body>
// (variables, resets, fonts). Images and fonts stay as absolute links rather than being inlined,
// so the HTML and CSS stay small and readable.

import type { ElementMap } from "@/app/api/audit/elements/route";
import { clean, fetchPage } from "@/app/(tools)/audit/lib/audit";

/** The page around an element: <html> and <body> attributes and the wrapper tags it sits in (outermost first). */
export type Shell = { html: string; body: string; wrappers: { tag: string; attrs: string }[] };

export type Capture = {
  /** SHA-256 of html + css: the same element on many pages is one capture. */
  hash: string;
  elId: string;
  name: string;
  template: string;
  /** Short text from the element (its heading), to tell apart elements with the same name. */
  heading: string;
  html: string;
  css: string;
  /** The page's scripts in order, as references: `h:<hash>` (code in `bodies`) or `m:<url>` (a module, loaded from its address). */
  scripts: string[];
  /** Script code by hash, shared by every element of the page. Not part of the element's hash. */
  bodies: Record<string, string>;
  /** What surrounds the element on its page, so page-level CSS and scripts find what they expect. Not part of the hash. */
  shell: Shell;
  origin: string;
  /** Paths of the pages it appears on. */
  pages: string[];
};

// ---------- stylesheets ----------

/** One stylesheet: parsed once, shared by every page that links it. */
type Sheet = { key: string; sheet: CSSStyleSheet };
export type SheetCache = Map<string, Promise<Sheet | null>>;

const DATA_OR_LOCAL = /^(data:|blob:|#|about:)/i;

function absolute(raw: string, base: string): string {
  const value = raw.trim();
  if (!value || DATA_OR_LOCAL.test(value)) return raw;
  try {
    return new URL(value, base).href;
  } catch {
    return raw;
  }
}

/** Makes every url(...) in CSS text absolute, and plain `@import "x"` into `@import url(x)`. */
export function absolutizeCss(css: string, base: string): string {
  return css
    .replace(/@import\s+(["'])([^"']+)\1/gi, (_, _q, url) => `@import url("${absolute(url, base)}")`)
    .replace(/url\(\s*(["']?)([^"')]*)\1\s*\)/gi, (_, _q, url) => `url("${absolute(url, base)}")`);
}

const IMPORT = /@import\s+url\(\s*"([^"]+)"\s*\)\s*([^;]*);/gi;
const MAX_IMPORT_DEPTH = 3;

/** A stylesheet's text with its @imports pulled in, every URL absolute. Failed requests give "". */
async function sheetText(url: string, cache: Map<string, Promise<string>>, depth = 0): Promise<string> {
  const hit = cache.get(url);
  if (hit) return hit;
  const job = (async () => {
    let text = "";
    try {
      const res = await fetchPage(url, "css");
      if (res.status < 400) text = absolutizeCss(res.body, res.url);
    } catch {
      return "";
    }
    return depth >= MAX_IMPORT_DEPTH ? text : inlineImports(text, cache, depth + 1);
  })();
  cache.set(url, job);
  return job;
}

async function inlineImports(text: string, cache: Map<string, Promise<string>>, depth: number): Promise<string> {
  const found = [...text.matchAll(IMPORT)];
  if (!found.length) return text;
  const bodies = await Promise.all(found.map((m) => sheetText(m[1], cache, depth)));
  let i = 0;
  return text.replace(IMPORT, (_, _url, media: string) => {
    const body = bodies[i++];
    const m = media.trim();
    return m && !/^(all|screen)$/i.test(m) ? `@media ${m} {\n${body}\n}` : body;
  });
}

function parseSheet(text: string): CSSStyleSheet | null {
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(text);
    return sheet;
  } catch {
    return null;
  }
}

/** Every stylesheet the page uses, in cascade order. */
async function pageSheets(doc: Document, pageUrl: string, texts: Map<string, Promise<string>>, cache: SheetCache): Promise<Sheet[]> {
  const jobs: Promise<Sheet | null>[] = [];
  let inline = 0;
  doc.querySelectorAll('link[rel~="stylesheet"][href], link[rel="preload"][as="style"][href], style').forEach((node) => {
    if (node.tagName === "STYLE") {
      const text = node.textContent ?? "";
      if (!text.trim()) return;
      const key = `inline:${pageUrl}#${inline++}`;
      const sheet = parseSheet(absolutizeCss(text, pageUrl));
      jobs.push(Promise.resolve(sheet && { key, sheet }));
      return;
    }
    const media = node.getAttribute("media") ?? "";
    if (/^\s*print\s*$/i.test(media)) return;
    const href = absolute(node.getAttribute("href") ?? "", pageUrl);
    let job = cache.get(href);
    if (!job) {
      job = sheetText(href, texts).then((text) => {
        const sheet = text ? parseSheet(text) : null;
        return sheet && { key: href, sheet };
      });
      cache.set(href, job);
    }
    jobs.push(job);
  });
  return (await Promise.all(jobs)).filter((s): s is Sheet => !!s);
}

// ---------- matching rules to elements ----------

/** Splits a selector list at its top-level commas. */
function splitSelectors(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === "," && depth === 0) {
      out.push(text.slice(start, i));
      start = i + 1;
    }
  }
  out.push(text.slice(start));
  return out.map((s) => s.trim()).filter(Boolean);
}

// States a parsed page never has: a rule for :hover still belongs to the element.
const DYNAMIC = /::?(?:before|after|first-line|first-letter|placeholder|selection|marker|backdrop|file-selector-button|hover|focus|focus-within|focus-visible|active|visited|link|any-link|target|-webkit-[\w-]+|-moz-[\w-]+)(?:\([^)]*\))?|::[\w-]+(?:\([^)]*\))?/gi;

function staticForm(selector: string): string {
  let s = selector.replace(DYNAMIC, "").trim();
  if (/^[>+~]/.test(s)) s = `*${s}`;
  if (!s || /[>+~]$/.test(s)) s += "*";
  return s;
}

type Targets = { root: Element; base: Element[]; known: Set<string> };

const knownCache = new WeakMap<Document, Set<string>>();
/** Every class used anywhere on the page. */
function knownClasses(doc: Document): Set<string> {
  let set = knownCache.get(doc);
  if (!set) {
    set = new Set();
    doc.querySelectorAll("[class]").forEach((el) => el.classList.forEach((c) => set!.add(c)));
    knownCache.set(doc, set);
  }
  return set;
}

const CLASS_TOKEN = /\.((?:[\w-]|\\.)+)/g;
const unescapeClass = (c: string) => c.replace(/\\(.)/g, "$1");

/**
 * A class no element on the page has is one a script adds later (.open, .is-active, .slick-active).
 * Rules needing it would never match the static page, so those classes are dropped from the test:
 * ".menu.open .list" is tried as ".menu .list", and a part made only of such classes matches anything.
 * Without this the preview's menus would open with no styling.
 */
function relaxed(selector: string, known: Set<string>): string {
  const parts = selector.split(/(\s*[>+~]\s*|\s+)(?![^(]*\))/);
  const compounds = parts.filter((_, i) => i % 2 === 0);
  if (compounds.length < 2 && !compounds.some((c) => /[^.\w-]/.test(c.replace(CLASS_TOKEN, "")))) return selector;
  return parts
    .map((part, i) => {
      if (i % 2) return part;
      const rest = part.replace(CLASS_TOKEN, (m, name) => (known.has(unescapeClass(name)) ? m : ""));
      if (rest === part) return part;
      return rest || compounds.length > 1 ? rest || "*" : part;
    })
    .join("");
}

/** Does this selector style the element, anything inside it, or the page's <html> / <body>? */
function selectorHits(selector: string, { root, base, known }: Targets): boolean {
  const s = relaxed(staticForm(selector), known);
  try {
    return root.matches(s) || root.querySelector(s) !== null || base.some((b) => b.matches(s));
  } catch {
    return true; // a selector this browser can't evaluate: keep the rule rather than lose styling
  }
}

type GroupRule = CSSRule & { cssRules: CSSRuleList };
const hasRules = (r: CSSRule): r is GroupRule => "cssRules" in r && !!(r as GroupRule).cssRules;
const head = (rule: CSSRule) => rule.cssText.slice(0, rule.cssText.indexOf("{")).trim();

function formatStyleRule(rule: CSSStyleRule): string {
  if (rule.cssRules?.length) return rule.cssText; // nested rules: leave as the browser wrote it
  const decls = rule.style.cssText
    .split(/;\s*(?![^(]*\))/)
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => `  ${d};`);
  return `${rule.selectorText} {\n${decls.join("\n")}\n}`;
}

type Pool = { fonts: CSSFontFaceRule[]; keyframes: CSSKeyframesRule[]; properties: CSSRule[] };

function keep(rules: CSSRuleList, targets: Targets, pool: Pool): string[] {
  const out: string[] = [];
  for (const rule of rules) {
    if (rule instanceof CSSStyleRule) {
      if (splitSelectors(rule.selectorText).some((s) => selectorHits(s, targets))) out.push(formatStyleRule(rule));
    } else if (rule instanceof CSSFontFaceRule) pool.fonts.push(rule);
    else if (rule instanceof CSSKeyframesRule) pool.keyframes.push(rule);
    else if (rule.constructor.name === "CSSPropertyRule") pool.properties.push(rule);
    else if (typeof CSSLayerStatementRule !== "undefined" && rule instanceof CSSLayerStatementRule) out.push(rule.cssText); // @layer order
    else if (hasRules(rule) && !(rule instanceof CSSImportRule)) {
      // @media, @supports, @container, @layer { }: kept when something inside is.
      const inner = keep(rule.cssRules, targets, pool);
      if (inner.length) out.push(`${head(rule)} {\n${inner.join("\n").replace(/^/gm, "  ")}\n}`);
    }
  }
  return out;
}

const familyOf = (rule: CSSFontFaceRule) => rule.style.getPropertyValue("font-family").replace(/["']/g, "").trim();

/** The CSS that styles `root`, from every stylesheet of its page. */
export function scopedCss(sheets: Sheet[], root: Element, doc: Document, inlineStyles: string): string {
  // The page's <html> and <body> and the wrappers around the element: rules for them are kept so the preview can rebuild them.
  const base = [doc.documentElement, doc.body].filter(Boolean);
  for (let a = root.parentElement; a && a !== doc.body && a !== doc.documentElement; a = a.parentElement) base.push(a);
  const targets: Targets = { root, base, known: knownClasses(doc) };
  const pool: Pool = { fonts: [], keyframes: [], properties: [] };
  const body: string[] = [];
  if (inlineStyles.trim()) body.push(inlineStyles.trim());
  for (const { sheet } of sheets) body.push(...keep(sheet.cssRules, targets, pool));

  // Fonts, animations and registered properties only when the kept CSS uses them (checked until nothing new appears).
  const used = (name: string, text: string) => !!name && new RegExp(`(^|[^\\w-])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\w-]|$)`, "i").test(text);
  const extras: string[] = [];
  const taken = new Set<CSSRule>();
  for (let grew = true; grew; ) {
    grew = false;
    const text = [...body, ...extras].join("\n");
    for (const rule of [...pool.fonts, ...pool.keyframes, ...pool.properties]) {
      if (taken.has(rule)) continue;
      const name = rule instanceof CSSFontFaceRule ? familyOf(rule) : rule instanceof CSSKeyframesRule ? rule.name : (rule as CSSRule & { name: string }).name;
      if (used(name, text)) {
        taken.add(rule);
        extras.push(rule.cssText);
        grew = true;
      }
    }
  }
  return [...extras, ...body].join("\n\n").trim();
}

// ---------- the element's HTML ----------

const URL_ATTRS = ["href", "src", "poster", "data-src", "data-bg", "data-background", "data-lazy-src", "action"];
const SRCSET_ATTRS = ["srcset", "data-srcset"];
const SKIP_URL = /^(#|mailto:|tel:|sms:|javascript:|data:|blob:)/i;
/** Containers get their own line and indent; inline tags are left untouched so spacing doesn't change. */
const BLOCK = /^(div|section|nav|header|footer|ul|ol|li|p|h[1-6]|figure|article|aside|form|main|picture|table|thead|tbody|tr|td|th|button)$/i;
const CONTAINER = /^(div|section|nav|header|footer|ul|ol|figure|article|aside|form|main|table|thead|tbody|tr)$/i;

/** The element's markup with scripts and comments removed and every link absolute. */
function elementHtml(source: Element, pageUrl: string): { html: string; styles: string } {
  const el = source.cloneNode(true) as Element;
  let styles = "";
  el.querySelectorAll("style").forEach((s) => {
    styles += `${absolutizeCss(s.textContent ?? "", pageUrl)}\n`;
    s.remove();
  });
  el.querySelectorAll("script, noscript, link, template").forEach((n) => n.remove());
  const walker = (source.ownerDocument as Document).createTreeWalker(el, NodeFilter.SHOW_COMMENT);
  const comments: Node[] = [];
  while (walker.nextNode()) comments.push(walker.currentNode);
  comments.forEach((c) => c.parentNode?.removeChild(c));

  for (const node of [el, ...el.querySelectorAll("*")]) {
    for (const attr of URL_ATTRS) {
      const v = node.getAttribute(attr);
      if (v && !SKIP_URL.test(v.trim())) node.setAttribute(attr, absolute(v, pageUrl));
    }
    for (const attr of SRCSET_ATTRS) {
      const v = node.getAttribute(attr);
      if (v) node.setAttribute(attr, v.split(",").map((part) => { const [u, ...rest] = part.trim().split(/\s+/); return [absolute(u, pageUrl), ...rest].join(" "); }).join(", "));
    }
    const style = node.getAttribute("style");
    if (style?.includes("url(")) node.setAttribute("style", absolutizeCss(style, pageUrl));
  }
  return { html: indent(el.outerHTML), styles };
}

function indent(html: string): string {
  let depth = 0;
  const out: string[] = [];
  for (const token of html.split(/(<[^>]+>)/)) {
    if (!token) continue;
    const tag = /^<(\/?)([a-z][\w-]*)[^>]*?(\/?)>$/i.exec(token);
    if (!tag) {
      out.push(token); // text
      continue;
    }
    const [, closing, name, selfClosing] = tag;
    if (closing) {
      if (CONTAINER.test(name)) {
        depth = Math.max(0, depth - 1);
        out.push(`\n${"  ".repeat(depth)}${token}`);
      } else out.push(token);
    } else if (BLOCK.test(name)) {
      out.push(`\n${"  ".repeat(depth)}${token}`);
      if (CONTAINER.test(name) && !selfClosing) depth++;
    } else out.push(token);
  }
  return out.join("").replace(/\n\s*\n/g, "\n").trim();
}

// ---------- the page around an element ----------

const attrsOf = (el: Element) =>
  [...el.attributes]
    .filter((a) => !/^on/i.test(a.name))
    .map((a) => `${a.name}="${a.value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`)
    .join(" ");

export function shellOf(doc: Document, root: Element): Shell {
  const wrappers: Shell["wrappers"] = [];
  for (let a = root.parentElement; a && a !== doc.body && a !== doc.documentElement; a = a.parentElement) wrappers.unshift({ tag: a.tagName.toLowerCase(), attrs: attrsOf(a) });
  return { html: attrsOf(doc.documentElement), body: doc.body ? attrsOf(doc.body) : "", wrappers };
}

// ---------- the preview page ----------

/**
 * Runs first in the preview frame. The frame is sandboxed without its own origin, so localStorage,
 * sessionStorage and cookies throw, and a site's scripts die on them: these stand in for them. Also
 * loads lazy images and backgrounds, stops "#" links from navigating the frame, and reports script
 * errors to the page around it.
 */
export const PREVIEW_SHIM = `<script>(function(){
function mem(){var d={};return{getItem:function(k){return k in d?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}
["localStorage","sessionStorage"].forEach(function(n){try{void window[n]}catch(e){try{Object.defineProperty(window,n,{value:mem(),configurable:true})}catch(_){}}});
try{void document.cookie}catch(e){var ck="";try{Object.defineProperty(document,"cookie",{get:function(){return ck},set:function(v){ck+=(ck?"; ":"")+String(v).split(";")[0]},configurable:true})}catch(_){}}
["pushState","replaceState"].forEach(function(m){var o=history[m];history[m]=function(){try{return o.apply(history,arguments)}catch(e){}}});
function say(m){try{parent.postMessage({capturePreview:1,msg:String(m)},"*")}catch(e){}}
addEventListener("error",function(e){if(e.target&&e.target!==window)return;say((e.message||"Script error")+(e.filename?" ("+e.filename.split("/").pop()+":"+e.lineno+")":""))},true);
addEventListener("unhandledrejection",function(e){say("Unhandled: "+(e.reason&&e.reason.message||e.reason))});
document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");if(a&&(a.getAttribute("href")||"").charAt(0)==="#")e.preventDefault()},true);
function lazy(){
  document.querySelectorAll("img,source,video,iframe").forEach(function(el){
    var s=el.getAttribute("data-src")||el.getAttribute("data-lazy-src")||el.getAttribute("data-original"),ss=el.getAttribute("data-srcset");
    if(s&&(!el.getAttribute("src")||/^data:/.test(el.getAttribute("src"))||el.tagName==="VIDEO"||el.tagName==="IFRAME"))el.setAttribute("src",s);
    if(ss)el.setAttribute("srcset",ss);
    if(el.getAttribute("loading")==="lazy")el.setAttribute("loading","eager");
  });
  document.querySelectorAll("[data-bg],[data-background],[data-background-image]").forEach(function(el){
    var v=el.getAttribute("data-bg")||el.getAttribute("data-background")||el.getAttribute("data-background-image");
    if(v&&!el.style.backgroundImage)el.style.backgroundImage="url("+v+")";
  });
}
document.addEventListener("DOMContentLoaded",lazy);addEventListener("load",function(){lazy();setTimeout(lazy,500)});
})()</script>`;

/** The page a preview frame shows: the element inside its wrappers, with its CSS, scripts and the shim. */
export function previewDocument(o: { html: string; css: string; scripts: string; shell?: Shell | null; pageUrl?: string; forceShow?: boolean }): string {
  const sh = o.shell;
  const open = (sh?.wrappers ?? []).map((w) => `<${w.tag}${w.attrs ? ` ${w.attrs}` : ""}>`).join("");
  const close = [...(sh?.wrappers ?? [])].reverse().map((w) => `</${w.tag}>`).join("");
  const base = o.pageUrl ? `<base href="${o.pageUrl.replace(/"/g, "%22")}" target="_blank">` : "";
  return `<!doctype html><html${sh?.html ? ` ${sh.html}` : ""}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${base}${PREVIEW_SHIM}<style>body{margin:0}${o.css.replace(/<\/style/gi, "<\\/style")}</style></head><body${sh?.body ? ` ${sh.body}` : ""}>${open}${o.html}${close}${o.scripts}${o.forceShow ? FORCE_SHOW_SCRIPT : ""}</body></html>`;
}

// ---------- showing hidden elements in a preview ----------

/** Names of elements that start hidden and open on a click. */
export const STARTS_HIDDEN = /side\s?-?menu|modal|pop-?up|drawer|overlay|dialog|off-?canvas|lightbox|consent|banner|floating/i;

/**
 * A script for the preview page only (the saved HTML is untouched) that opens a side menu or popup:
 * gives it the classes sites use for "open", then undoes whatever hides it: display none, hidden
 * attribute, zero opacity, or a transform that slides it off screen. A transform that merely
 * centres a popup is left alone. Runs again shortly after, in case the site's scripts close it.
 */
export const FORCE_SHOW_SCRIPT = `<script>(function(){
var OPEN=["show","shown","open","opened","is-open","is-opened","active","is-active","visible","is-visible","in","expanded"];
function offscreen(el){var r=el.getBoundingClientRect();return r.width>0&&(r.left>=innerWidth||r.right<=0||r.top>=innerHeight||r.bottom<=0)}
function fix(el,deep){
  el.removeAttribute("hidden");el.removeAttribute("inert");if(el.getAttribute("aria-hidden")==="true")el.setAttribute("aria-hidden","false");
  OPEN.forEach(function(c){el.classList.add(c)});
  el.style.setProperty("transition","none","important");
  var s=getComputedStyle(el);
  if(s.display==="none"&&deep<2)el.style.setProperty("display",el.tagName==="LI"||el.tagName==="SPAN"?"block":"block","important");
  if(s.visibility==="hidden")el.style.setProperty("visibility","visible","important");
  if(parseFloat(s.opacity)===0)el.style.setProperty("opacity","1","important");
  if(s.pointerEvents==="none"&&deep<2)el.style.setProperty("pointer-events","auto","important");
  if(offscreen(el)){el.style.setProperty("transform","none","important");el.style.setProperty("translate","none","important");
    if(offscreen(el)){el.style.setProperty("position","relative","important");el.style.setProperty("inset","auto","important")}}
  if(deep<3)for(var i=0;i<el.children.length;i++)if(!/^(SCRIPT|STYLE|LINK)$/.test(el.children[i].tagName))fix(el.children[i],deep+1);
}
function run(){var root=document.querySelector("body > [data-el-id]")||document.body.firstElementChild;if(!root)return;
  OPEN.forEach(function(c){document.body.classList.add(c)});
  document.body.style.setProperty("overflow","auto","important");fix(root,0)}
addEventListener("load",function(){run();setTimeout(run,400)});
})()</script>`;

// ---------- capturing a page ----------

async function sha256(text: string): Promise<string> {
  if (crypto?.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  let h = 0xcbf29ce4; // FNV-1a fallback for pages without Web Crypto
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `fnv-${h.toString(16)}-${text.length}`;
}

// ---------- the page's scripts ----------
//
// SingleFile's keep-scripts mode fetches every script and embeds its code, so the saved page works
// without the site. Same here, except the code is kept apart from the element (see /api/captures),
// since the same few bundles serve every element of a site.

const TRACKING_SRC = /googletagmanager|google-analytics|googleadservices|doubleclick|gtag|facebook\.net|fbevents|hotjar|clarity\.ms|cloudflareinsights|cdn-cgi|recaptcha|sentry|segment\.|mixpanel|intercom|hs-scripts|hs-analytics|hubspot|tiktok|linkedin|pinterest|onetrust|cookiebot|usercentrics|fullstory|newrelic|datadog|rudderstack|amplitude|posthog|crazyegg|mouseflow/i;
const TRACKING_INLINE = /gtag\(|dataLayer|fbq\(|_hsq|clarity\(|_gaq|googletag|ttq\.|snaptr|posthog|__cf_|cloudflare/i;
const MAX_SCRIPT = 1_500_000;

async function scriptText(url: string, cache: Map<string, Promise<string>>): Promise<string> {
  let job = cache.get(url);
  if (!job) {
    job = fetchPage(url, "js").then(
      (res) => (res.status < 400 && res.body.length <= MAX_SCRIPT ? res.body : ""),
      () => "",
    );
    cache.set(url, job);
  }
  return job;
}

/** The page's own scripts in order, minus analytics, consent banners and JSON-LD. */
async function collectScripts(doc: Document, pageUrl: string, cache: Map<string, Promise<string>>): Promise<{ scripts: string[]; bodies: Record<string, string> }> {
  const jobs: Promise<{ ref: string; body?: string } | null>[] = [];
  doc.querySelectorAll("script").forEach((s) => {
    const type = (s.getAttribute("type") ?? "").toLowerCase();
    if (s.hasAttribute("nomodule") || (type && !/^(module|(text|application)\/(x-)?(javascript|ecmascript))$/.test(type))) return;
    const src = s.getAttribute("src");
    if (src) {
      const abs = absolute(src, pageUrl);
      if (TRACKING_SRC.test(abs)) return;
      if (type === "module") return void jobs.push(Promise.resolve({ ref: `m:${abs}` }));
      jobs.push(scriptText(abs, cache).then(async (body) => (body ? { ref: `h:${await sha256(body)}`, body } : null)));
      return;
    }
    const body = s.textContent ?? "";
    if (!body.trim() || type === "module" || TRACKING_INLINE.test(body)) return;
    jobs.push(sha256(body).then((h) => ({ ref: `h:${h}`, body })));
  });
  const scripts: string[] = [];
  const bodies: Record<string, string> = {};
  for (const r of await Promise.all(jobs)) {
    if (!r) continue;
    scripts.push(r.ref);
    if (r.body) bodies[r.ref.slice(2)] = r.body;
  }
  return { scripts, bodies };
}

/** The scripts as tags for a preview page: classic code embedded, modules by address. */
export function scriptTags(scripts: string[], bodies: Record<string, string>): string {
  return scripts
    .map((ref) => {
      if (ref.startsWith("m:")) return `<script type="module" src="${ref.slice(2).replace(/"/g, "%22")}"></script>`;
      const body = bodies[ref.slice(2)];
      return body === undefined ? "" : `<script>${body.replace(/<\/script/gi, "<\\/script")}</script>`;
    })
    .join("\n");
}

export type SiteCaches = { texts: Map<string, Promise<string>>; sheets: SheetCache; scripts: Map<string, Promise<string>> };
export const newSiteCaches = (): SiteCaches => ({ texts: new Map(), sheets: new Map(), scripts: new Map() });

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * Every known LP element on a parsed page (the outermost ones; an element inside another is part of it),
 * each as HTML + the CSS that styles it.
 */
export async function capturePage(doc: Document, pageUrl: string, elMap: ElementMap, caches: SiteCaches): Promise<Capture[]> {
  const found = [...doc.querySelectorAll("[data-el-id]")].filter((el) => {
    const known = elMap[el.getAttribute("data-el-id") ?? ""];
    if (!known) return false;
    const outer = el.parentElement?.closest("[data-el-id]");
    return !(outer && elMap[outer.getAttribute("data-el-id") ?? ""]);
  });
  if (!found.length) return [];
  const sheets = await pageSheets(doc, pageUrl, caches.texts, caches.sheets);
  const u = new URL(pageUrl);
  const { scripts, bodies } = await collectScripts(doc, pageUrl, caches.scripts);
  const out: Capture[] = [];
  for (const el of found) {
    const elId = el.getAttribute("data-el-id") ?? "";
    const [name, template] = elMap[elId];
    const { html, styles } = elementHtml(el, pageUrl);
    const css = scopedCss(sheets, el, doc, styles);
    out.push({
      hash: await sha256(`${html}\u0000${css}`),
      elId,
      name: name || "Element",
      template: template || "",
      heading: clean(el.querySelector("h1, h2, h3")?.textContent).slice(0, 60),
      html,
      css,
      scripts,
      bodies,
      shell: shellOf(doc, el),
      origin: u.origin,
      pages: [u.pathname || "/"],
    });
    await tick(); // keep the page responsive while a big stylesheet is matched
  }
  return out;
}
